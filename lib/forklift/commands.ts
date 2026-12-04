import {addDays,defaultSettings,monday,today,shifts,shiftTypes,validDate,seedState,type State,type Week,type Employee,type Leave,type Weekend,type Overtime,type Settings} from './model';
import {conflicts,coverage,nextWeek,proposeLeaves,proposeWeekend} from './planning';
export type Command={type:'quickSave'|'employee'|'week'|'approve'|'generate'|'recalculate'|'leave'|'removeLeave'|'weekend'|'removeWeekend'|'autoLeaves'|'autoWeekend'|'overtime'|'settings';value:unknown;reason:string};
function assert(ok:unknown,message:string):asserts ok{if(!ok)throw Error(message);}
const text=(v:unknown,max:number)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const time=(v:unknown)=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const identifier=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
export function validateState(s:State){
 assert(s.employees.length<=100&&s.weeks.length<=1000&&s.leaves.length<=10000&&s.overtime.length<=10000,'Kayıt sınırı aşıldı.');
 const ids=new Set<string>();for(const e of s.employees){assert(identifier(e.id)&&text(e.name,100)&&typeof e.active==='boolean','Geçersiz personel.');assert(!ids.has(e.id),'Mükerrer personel.');ids.add(e.id);}
 const person=(id:unknown)=>assert(typeof id==='string'&&ids.has(id),'Personel bulunamadı.');
 const dates=new Set<string>();for(const w of s.weeks){assert(validDate(w.week)&&monday(w.week)===w.week,'Hafta pazartesi başlamalı.');assert(!dates.has(w.week),'Mükerrer hafta.');dates.add(w.week);assert(['draft','approved'].includes(w.status)&&typeof w.partial==='boolean'&&typeof w.stale==='boolean'&&typeof w.note==='string'&&w.note.length<=1500,'Geçersiz hafta.');const all:string[]=[];for(const k of shifts){assert(Array.isArray(w.assignments[k])&&w.assignments[k].length<=shiftTypes[k].count,'Vardiya kapasitesi aşıldı.');w.assignments[k].forEach(person);all.push(...w.assignments[k]);}assert(all.length===new Set(all).size,'Bir personel aynı haftada birden çok vardiyaya atanamaz.');}
 const unique=new Set<string>();for(const l of s.leaves){assert(identifier(l.id)&&validDate(l.date)&&text(l.reason,500)&&typeof l.manual==='boolean','Geçersiz izin.');person(l.employeeId);const key=l.employeeId+':'+l.date;assert(!unique.has(key),'Aynı kişiye aynı gün iki izin kaydı var.');unique.add(key);}
 const weekendKeys=new Set<string>();for(const w of s.weekends){person(w.employeeId);assert(identifier(w.id)&&validDate(w.date)&&validDate(w.week)&&monday(w.date)===w.week&&[addDays(w.week,5),addDays(w.week,6)].includes(w.date)&&shifts.includes(w.shift),'Geçersiz hafta sonu kaydı.');const key=w.date+':'+w.shift+':'+w.employeeId;assert(!weekendKeys.has(key),'Mükerrer hafta sonu kaydı.');weekendKeys.add(key);}
 for(const o of s.overtime){person(o.employeeId);assert(identifier(o.id)&&validDate(o.date)&&time(o.start)&&time(o.end)&&o.start!==o.end&&text(o.reason,500)&&typeof o.note==='string'&&o.note.length<=1000&&['pending','approved','rejected'].includes(o.status),'Geçersiz mesai kaydı.');}
 const x=s.settings;assert(Number.isFinite(x.minRestHours)&&x.minRestHours>=0&&x.minRestHours<=24,'Dinlenme sınırı 0–24 saat olmalı.');assert(x.maxWeeklyHours===null||Number.isFinite(x.maxWeeklyHours)&&x.maxWeeklyHours>=8&&x.maxWeeklyHours<=168,'Haftalık saat sınırı geçersiz.');for(const k of shifts)assert(Number.isInteger(x.weekendMinimum[k])&&x.weekendMinimum[k]>=0&&x.weekendMinimum[k]<=10,'Hafta sonu ihtiyaç sayısı 0–10 olmalı.');for(const n of [x.saturdayLeaves,x.sundayLeaves])assert(Number.isInteger(n)&&n>=0&&n<=100,'İzin sayısı geçersiz.');
 for(const list of [s.leaves,s.weekends,s.overtime])assert(new Set(list.map(r=>r.id)).size===list.length,'Mükerrer kayıt kimliği.');
}
function replace<T extends {id:string}>(rows:T[],value:T){return [...rows.filter(r=>r.id!==value.id),value];}
export function applyCommand(state:State,command:Command):{state:State;warnings:string[]}{
 assert(command&&(command.type==='quickSave'||text(command.reason,500)),'Değişiklik nedeni gerekli (en fazla 500 karakter).');
 const s=structuredClone(state),warnings:string[]=[];const value=command.value;
 const active=(id:string)=>assert(s.employees.some(e=>e.id===id&&e.active),'Pasif veya bilinmeyen personel planlanamaz.');
 const weekDate=()=>{assert(validDate(value)&&monday(value)===value,'Geçerli pazartesi tarihi gerekli.');return value;};
 const saveWeek=(w:Week)=>{s.weeks=[...s.weeks.filter(old=>old.week!==w.week),w];for(const future of s.weeks)if(future.week>w.week&&future.status==='draft')future.stale=true;};
 switch(command.type){
 case 'quickSave':{
  const v=value as {week:string;assignments:Week['assignments'];leaves:{employeeId:string;date:string}[]};
  assert(v&&validDate(v.week)&&monday(v.week)===v.week&&v.assignments&&Array.isArray(v.leaves),'Geçersiz haftalık plan.');
  if(!s.employees.length)s.employees=seedState().employees;
  for(const k of shifts){assert(Array.isArray(v.assignments[k]),'Geçersiz vardiya.');v.assignments[k].forEach(active);}
  const ids=new Set(s.employees.filter(e=>e.active).map(e=>e.id));
  const end=addDays(v.week,6);
  for(const l of v.leaves)assert(l&&ids.has(l.employeeId)&&validDate(l.date)&&l.date>=v.week&&l.date<=end,'İzin seçilen haftada olmalı.');
  const old=s.weeks.find(w=>w.week===v.week);
  saveWeek({week:v.week,assignments:v.assignments,status:old?.status??'draft',partial:old?.partial??false,note:old?.note??'',stale:false});
  s.leaves=s.leaves.filter(l=>!ids.has(l.employeeId)||l.date<v.week||l.date>end);
  s.leaves.push(...v.leaves.map(l=>({...l,id:`leave-${l.employeeId}-${l.date}`,reason:'İzin',manual:true})));
  s.weekends=s.weekends.filter(w=>w.week!==v.week||!ids.has(w.employeeId));
  for(const shift of shifts)for(const employeeId of v.assignments[shift])for(const date of [addDays(v.week,5),end]){
   if(!v.leaves.some(l=>l.employeeId===employeeId&&l.date===date))s.weekends.push({id:`weekend-${employeeId}-${date}`,week:v.week,date,shift,employeeId});
  }
  break;
 }
 case 'employee':{const e=value as Employee;assert(e&&identifier(e.id),'Geçersiz personel.');s.employees=replace(s.employees,e);break;}
 case 'week':{const w=value as Week;assert(w&&validDate(w.week),'Geçersiz hafta.');const old=s.weeks.find(x=>x.week===w.week);assert(w.status==='draft'||old?.status==='approved','Yeni hafta doğrudan onaylanamaz.');shifts.flatMap(k=>w.assignments[k]).forEach(active);const prev=s.weeks.find(p=>p.week===addDays(w.week,-7));if(prev&&!prev.partial){const same=(a:string[],b:string[])=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());if(!same(w.assignments.morning,prev.assignments.evening)||!w.assignments.evening.includes(prev.assignments.night[0])||!prev.assignments.morning.includes(w.assignments.night[0]))warnings.push('Manuel değişiklik haftalık geçiş düzeninden farklı. Sonraki taslaklar yeniden hesaplanmalı.');}saveWeek({...w,status:old?.status==='approved'?'approved':'draft',stale:false});if(old?.status==='approved')warnings.push('Onaylı haftada açık manuel düzeltme yapıldı; önceki kayıt denetim günlüğünde saklanır.');break;}
 case 'generate':{const date=weekDate();const p=nextWeek(s,date);saveWeek(p.plan);warnings.push(...p.warnings);break;}
 case 'recalculate':{const date=weekDate();const targets=s.weeks.filter(w=>w.week>=date&&w.status==='draft').sort((a,b)=>a.week.localeCompare(b.week));assert(targets.length>0,'Yeniden hesaplanacak taslak yok.');for(const w of targets){const p=nextWeek(s,w.week);saveWeek(p.plan);warnings.push(...p.warnings.map(m=>`${w.week}: ${m}`));}break;}
 case 'approve':{const w=s.weeks.find(w=>w.week===weekDate());assert(w&&!w.partial&&!w.stale,'Tam ve güncel bir taslak gerekli.');for(const k of shifts){assert(w.assignments[k].length===shiftTypes[k].count,'Onay için 2 sabah, 2 akşam, 1 gece gerekli.');w.assignments[k].forEach(active);}w.status='approved';break;}
 case 'leave':{const l=value as Leave;active(l.employeeId);s.leaves=replace(s.leaves,{...l,manual:true});break;}
 case 'removeLeave':assert(typeof value==='string','Geçersiz kimlik.');s.leaves=s.leaves.filter(l=>l.id!==value);break;
 case 'weekend':{const a=value as Weekend;active(a.employeeId);s.weekends=replace(s.weekends,a);break;}
 case 'removeWeekend':assert(typeof value==='string','Geçersiz kimlik.');s.weekends=s.weekends.filter(a=>a.id!==value);break;
 case 'autoLeaves':{assert(!(s.weeks.find(w=>w.week===value)?.status==='approved'&&String(value)<monday(today())),'Onaylı geçmiş haftaya otomatik izin eklenmez.');const p=proposeLeaves(s,weekDate());s.leaves.push(...p.leaves);warnings.push(...p.warnings);break;}
 case 'autoWeekend':{assert(!(s.weeks.find(w=>w.week===value)?.status==='approved'&&String(value)<monday(today())),'Onaylı geçmiş hafta sonu otomatik değiştirilmez.');const p=proposeWeekend(s,weekDate());s.weekends.push(...p.assignments);warnings.push(...p.warnings);break;}
 case 'overtime':{const o=value as Overtime;active(o.employeeId);s.overtime=replace(s.overtime,o);break;}
 case 'settings':s.settings={...defaultSettings,...value as Settings};break;
 default:throw Error('Desteklenmeyen işlem.');
 }
 validateState(s);
 // Existing issues can be repaired incrementally; a mutation cannot introduce new conflicts.
 const oldConflicts=new Set(conflicts(state)),newConflicts=conflicts(s);const introduced=newConflicts.filter(e=>!oldConflicts.has(e));assert(!introduced.length,introduced.join('\n'));
 if(command.type==='approve')assert(!newConflicts.length,newConflicts.join('\n'));
 warnings.push(...newConflicts);
 for(const w of s.weeks.filter(w=>w.status==='approved'&&!w.partial))for(const k of shifts)assert(w.assignments[k].length===shiftTypes[k].count,'Onaylı tam plan eksik bırakılamaz.');
 if(typeof value==='string'&&validDate(value))warnings.push(...coverage(s,value));
 s.revision=state.revision+1;return {state:s,warnings:[...new Set(warnings)]};
}
