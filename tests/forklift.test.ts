import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import type {PoolClient} from 'pg';
import {addDays,seedState,shifts,hours,type State} from '../lib/forklift/model';
import {nextWeek,conflicts,proposeWeekend,proposeLeaves} from '../lib/forklift/planning';
import {applyCommand,validateState} from '../lib/forklift/commands';
import {scheduleDocument,scheduleSheets,employeeStats,overtimeTotal} from '../lib/forklift/report';
import {exportReport} from '../lib/warehouse/files';
import {readState,persist,seedWithClient,commitCommand,VersionConflict} from '../lib/forklift/store';
import * as XLSX from 'xlsx';
const cmd=(s:State,type:Parameters<typeof applyCommand>[1]['type'],value:unknown)=>applyCommand(s,{type,value,reason:'Test değişikliği'}).state;
function advance(s:State,date:string){const p=nextWeek(s,date);s.weeks.push({...p.plan,status:'approved'});return p;}
test('requested 14 December distribution and recent-night avoidance',()=>{
 const s=seedState();const {plan,warnings}=nextWeek(s,'2026-12-14');assert.deepEqual(plan.assignments.morning,['operator-3','operator-4']);assert.deepEqual(new Set(plan.assignments.evening),new Set(['operator-1','operator-5']));assert.deepEqual(plan.assignments.night,['operator-2']);assert.equal(plan.status,'draft');assert.ok(warnings.some(w=>w.includes('bilinmiyor')));assert.equal(s.weeks.length,3);
});
test('five week and 52 week simulation verifies transition rules and balance',()=>{
 const s=seedState();for(let i=1;i<52;i++){const week=addDays('2026-12-07',7*i),prev=s.weeks.find(w=>w.week===addDays(week,-7))!;const {plan}=advance(s,week);assert.deepEqual(new Set(plan.assignments.morning),new Set(prev.assignments.evening));assert.ok(plan.assignments.evening.includes(prev.assignments.night[0]));assert.ok(prev.assignments.morning.includes(plan.assignments.night[0]));}
 const full=s.weeks.filter(w=>!w.partial);for(let start=0;start<=full.length-5;start++)for(const e of s.employees){const span=full.slice(start,start+5);assert.equal(span.filter(w=>w.assignments.morning.includes(e.id)).length,2);assert.equal(span.filter(w=>w.assignments.evening.includes(e.id)).length,2);assert.equal(span.filter(w=>w.assignments.night.includes(e.id)).length,1);}
 for(const shift of shifts){const counts=s.employees.map(e=>full.filter(w=>w.assignments[shift].includes(e.id)).length);assert.ok(Math.max(...counts)-Math.min(...counts)<=1);}
});
test('missing histories remain partial, inactive/missing roster is not invented',()=>{
 const s=seedState();assert.equal(s.weeks[0].assignments.morning.length,0);const missing=structuredClone(s);missing.weeks.pop();assert.throws(()=>nextWeek(missing,'2026-12-07'),/tam/);s.employees[0].active=false;assert.throws(()=>nextWeek(s,'2026-12-14'),/pasif/);s.employees[0].active=true;s.weeks[2].assignments.morning.pop();assert.throws(()=>nextWeek(s,'2026-12-14'),/2 sabah/);
});
test('approved weeks cannot be automatically changed; edits mark future drafts stale',()=>{
 let s=seedState();assert.throws(()=>cmd(s,'generate','2026-12-07'),/Onaylanmış/);s=cmd(s,'generate','2026-12-14');s=cmd(s,'generate','2026-12-21');const edited={...s.weeks.find(w=>w.week==='2026-12-07')!,note:'Manuel açıklama'};s=cmd(s,'week',edited);assert.ok(s.weeks.find(w=>w.week==='2026-12-14')?.stale);assert.throws(()=>cmd(s,'approve','2026-12-14'),/güncel/);s=cmd(s,'recalculate','2026-12-14');assert.equal(s.weeks.find(w=>w.week==='2026-12-21')?.stale,false);assert.equal(s.weeks.find(w=>w.week==='2026-12-07')?.note,'Manuel açıklama');
});
test('leave overlap, working intervals, rest and configurable hours are checked',()=>{
 let s=seedState();s=cmd(s,'leave',{id:'leave1',employeeId:'operator-1',date:'2026-12-12',reason:'Özel izin',manual:true});assert.throws(()=>cmd(s,'weekend',{id:'a',week:'2026-12-07',date:'2026-12-12',employeeId:'operator-1',shift:'morning'}),/izin/);
 assert.throws(()=>cmd(s,'overtime',{id:'o',employeeId:'operator-1',date:'2026-12-07',start:'09:00',end:'10:00',reason:'Test',note:'',status:'pending'}),/çakış/);
 assert.throws(()=>cmd(s,'weekend',{id:'a',week:'2026-12-07',date:'2026-12-12',employeeId:'operator-3',shift:'morning'}),/dinlenme/);
 const limited=structuredClone(s);limited.settings.maxWeeklyHours=32;assert.ok(conflicts(limited).some(e=>e.includes('sınırı')));
});
test('manual leave is preserved and weekend shortfalls are explicit',()=>{
 const s=seedState();s.leaves.push({id:'manual',employeeId:'operator-1',date:'2026-12-12',reason:'Dokunma',manual:true});const leaves=proposeLeaves(s,'2026-12-07');assert.equal(s.leaves[0].reason,'Dokunma');assert.ok(!leaves.leaves.some(l=>l.employeeId==='operator-1'));
 for(const e of s.employees)s.leaves.push({id:'sun-'+e.id,employeeId:e.id,date:'2026-12-13',reason:'İzin',manual:true});const proposal=proposeWeekend(s,'2026-12-07');assert.ok(proposal.warnings.some(w=>w.includes('2026-12-13')));assert.equal(proposal.assignments.some(a=>a.date==='2026-12-13'),false);assert.deepEqual(conflicts({...s,weekends:proposal.assignments}),[]);
});
test('normal weekend proposal respects real timestamps and leaves',()=>{
 const s=seedState(),p=proposeWeekend(s,'2026-12-07');assert.equal(p.assignments.length,6);assert.deepEqual(conflicts({...s,weekends:p.assignments}),[]);
});
test('reports use the same real names/hours and Excel preserves Turkish strings',()=>{
 const s=seedState(),doc=scheduleDocument(s,'2026-12-07');assert.deepEqual(doc.sections[0].cells,[['Oktay Güvercin','İskender Yüksel'],['Gökmen Demir','Hasan Sert'],['Abdulkerim Toprak']]);assert.deepEqual(doc.sections[0].columns,['08:00–16:00','16:00–00:00','00:00–08:00']);assert.ok(doc.subtitle.includes('ONAYLI'));
 const book=XLSX.read(exportReport(scheduleSheets(s,'2026-12-07')),{type:'array'});const text=JSON.stringify(XLSX.utils.sheet_to_json(book.Sheets['Vardiya Listesi']));assert.ok(text.includes('İskender Yüksel'));assert.ok(text.includes('00:00–08:00'));assert.ok(text.includes('Planlanmadı'));
 assert.equal(hours({date:'2026-12-13',start:'23:00',end:'01:00'}),2);const stats=employeeStats(s,'2026-11-23','2026-12-13');assert.equal(stats[0].night,1);assert.equal(stats[1].lastNight,'Bilinmiyor');
});
test('migration is additive/idempotent, normalized persistence roundtrips and FK/unique constraints apply',async()=>{
 const db=new PGlite();try{await db.exec("CREATE TABLE existing_data(id int primary key, value text); INSERT INTO existing_data VALUES(1,'preserve')");const sql=readFileSync('db/migrations/001_forklift.sql','utf8');await db.exec(sql);await db.exec(sql);
 const c={query:async(sql:string,args?:unknown[])=>db.query(sql,args)} as unknown as PoolClient;
 const seed=seedState();validateState(seed);await persist(c,seed);await persist(c,seed);let loaded=await readState(c);assert.equal(loaded.employees.length,5);assert.equal(loaded.weeks.length,3);assert.equal((await db.query<{value:string}>('SELECT value FROM existing_data')).rows[0].value,'preserve');
 const next=cmd(loaded,'generate','2026-12-14');await persist(c,next);loaded=await readState(c);assert.deepEqual(loaded.weeks.find(w=>w.week==='2026-12-14')?.assignments.night,['operator-2']);
 await assert.rejects(db.query("INSERT INTO forklift_shift_assignments VALUES('2026-12-07','unknown','night')"));await assert.rejects(db.query("INSERT INTO forklift_shift_assignments VALUES('2026-12-07','operator-1','night')"));
 }finally{await db.close();}
});

import {createCanvas,loadImage} from '@napi-rs/canvas';
import {renderSchedule} from '../lib/forklift/png';
test('PNG renderer produces a real high-resolution deterministic image without clipped long notes',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'document');const texts:string[]=[];
 Object.defineProperty(globalThis,'document',{configurable:true,value:{fonts:{ready:Promise.resolve()},createElement:()=>{const canvas=createCanvas(1,1);const context=canvas.getContext('2d');const draw=context.fillText.bind(context);context.fillText=(...args:Parameters<typeof draw>)=>{texts.push(args[0]);return draw(...args);};return Object.assign(canvas,{toBlob:(callback:(b:Blob)=>void)=>{void canvas.encode('png').then(data=>callback(new Blob([new Uint8Array(data)],{type:'image/png'})));}});}}});
 try{const s=seedState();s.weeks[2].note='İzin açıklaması: Çalışma planı. '+('UzunNot'.repeat(50));const doc=scheduleDocument(s,'2026-12-07');const blob=await renderSchedule(doc);const image=await loadImage(Buffer.from(await blob.arrayBuffer()));assert.equal(image.width,1800);assert.ok(image.height>1400);for(const e of s.employees)assert.ok(texts.includes(e.name));assert.ok(texts.includes('08:00–16:00'));const second=await renderSchedule(doc);assert.deepEqual(Buffer.from(await second.arrayBuffer()),Buffer.from(await blob.arrayBuffer()));}
 finally{if(original)Object.defineProperty(globalThis,'document',original);else Reflect.deleteProperty(globalThis,'document');}
});

test('future draft projection also preserves five-week fairness without inventing actual history',()=>{
 let s=seedState();for(let i=1;i<15;i++)s=cmd(s,'generate',addDays('2026-12-07',i*7));const full=s.weeks.filter(w=>!w.partial).sort((a,b)=>a.week.localeCompare(b.week));for(let i=0;i<=full.length-5;i++)for(const e of s.employees)assert.equal(full.slice(i,i+5).filter(w=>w.assignments.night.includes(e.id)).length,1);assert.equal(s.weeks.filter(w=>w.status==='approved').length,3);
});
test('approved overtime is split across week/month/year midnight boundaries',()=>{
 const s=seedState();s.overtime=[{id:'extra',employeeId:'operator-1',date:'2026-12-31',start:'23:00',end:'01:00',reason:'Test',note:'',status:'approved'}];assert.equal(overtimeTotal(s,'operator-1','2026-01-01','2026-12-31'),1);assert.equal(overtimeTotal(s,'operator-1','2027-01-01','2027-12-31'),1);
});

test('seeding preserves edited records; atomic revision checks and audit record changes',async()=>{
 const db=new PGlite();try{await db.exec(readFileSync('db/migrations/001_forklift.sql','utf8'));const c={query:async(sql:string,args?:unknown[])=>db.query(sql,args)} as unknown as PoolClient;
 assert.equal(await seedWithClient(c),true);const initial=await readState(c);
 const command={type:'employee' as const,value:{...initial.employees[0],name:'Düzenlenmiş Personel'},reason:'Manuel düzeltme'};
 const saved=await commitCommand(c,command,initial.revision,'test-session');assert.equal(saved.state.revision,1);assert.equal(await seedWithClient(c),false);assert.equal((await readState(c)).employees[0].name,'Düzenlenmiş Personel');
 await assert.rejects(commitCommand(c,command,0,'stale-session'),VersionConflict);
 const logs=await db.query<{actor:string;before_value:State;after_value:State}>("SELECT actor,before_value,after_value FROM forklift_audit_logs WHERE action='employee'");assert.equal(logs.rows.length,1);assert.equal(logs.rows[0].actor,'test-session');assert.equal(logs.rows[0].before_value.employees[0].name,'Oktay Güvercin');assert.equal(logs.rows[0].after_value.employees.find(e=>e.id==='operator-1')!.name,'Düzenlenmiş Personel');
 await assert.rejects(commitCommand(c,{type:'employee',value:{id:'bad',name:'',active:true},reason:'Invalid'},1,'session'));assert.equal((await readState(c)).revision,1);
 }finally{await db.close();}
});

import {sameOrigin} from '../lib/forklift/http';
test('same-origin check supports public proxy host but rejects foreign/missing origins',()=>{
 assert.equal(sameOrigin(new Request('http://localhost:3000',{headers:{host:'cleanguy.tech',origin:'https://cleanguy.tech','x-forwarded-proto':'https'}})),true);
 assert.equal(sameOrigin(new Request('http://localhost:3000',{headers:{host:'cleanguy.tech',origin:'https://evil.example','x-forwarded-proto':'https'}})),false);
 assert.equal(sameOrigin(new Request('http://localhost:3000',{headers:{host:'cleanguy.tech'}})),false);
});

test('quick save stores shifts and leave days together without a reason',()=>{
 const s=seedState();const week='2026-12-07';
 const result=applyCommand(s,{type:'quickSave',reason:'',value:{week,assignments:s.weeks[2].assignments,leaves:[{employeeId:'operator-1',date:'2026-12-12'}]}}).state;
 assert.equal(result.revision,1);assert.equal(result.leaves.length,1);
 assert.equal(result.weekends.length,9);
 assert.ok(!result.weekends.some(w=>w.employeeId==='operator-1'&&w.date==='2026-12-12'));
 assert.deepEqual(result.weeks.slice(0,2),s.weeks.slice(0,2));
 assert.throws(()=>applyCommand(s,{type:'quickSave',reason:'',value:{week,assignments:s.weeks[2].assignments,leaves:[{employeeId:'operator-1',date:'2026-12-20'}]}}),/haftada/);
});
test('quick save initializes only the roster and selected week on an empty database',()=>{
 const s=seedState();const assignments=s.weeks[2].assignments;s.employees=[];s.weeks=[];
 const result=applyCommand(s,{type:'quickSave',reason:'',value:{week:'2026-12-07',assignments,leaves:[]}}).state;
 assert.equal(result.employees.length,5);assert.equal(result.weeks.length,1);
 assert.equal(s.employees.length,0);
});
