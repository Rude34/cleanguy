import {addDays,interval,monday,shifts,shiftTypes,type State,type Week,type Weekend,type Leave,type Shift} from './model';
export function nextWeek(state:State,week:string):{plan:Week;warnings:string[]}{
 if(state.weeks.find(w=>w.week===week)?.status==='approved')throw Error('Onaylanmış hafta otomatik hesaplamayla değiştirilemez.');
 const previous=state.weeks.find(w=>w.week===addDays(week,-7));
 if(!previous||previous.partial||previous.stale)throw Error('Önceki haftanın tam ve güncel planı gerekli. Eksik vardiyalar tahmin edilmez.');
 const active=new Set(state.employees.filter(e=>e.active).map(e=>e.id));const ids=shifts.flatMap(s=>previous.assignments[s]);
 if(ids.length!==5||new Set(ids).size!==5||previous.assignments.morning.length!==2||previous.assignments.evening.length!==2||previous.assignments.night.length!==1)throw Error('Önceki hafta 2 sabah, 2 akşam, 1 gece olmalıdır.');
 if(ids.some(id=>!active.has(id)))throw Error('Önceki planda pasif personel var. Geçiş kurallarını bozmadan otomatik plan yapılamıyor; manuel düzenleyin.');
 const warnings:string[]=[];if(state.weeks.some(w=>w.week<week&&w.status==='draft'))warnings.push('Gelecek rotasyonunda önceki taslak atamalar da geçici plan geçmişi olarak kullanıldı; bunlar gerçekleşmiş çalışma sayılmaz.');if(active.size!==5)warnings.push('Rotasyon mevcut beş kişilik kadroyu izler. Ek personel için manuel kadro değişikliği gerekir.');
 const history=(id:string)=>state.weeks.filter(w=>w.week<week&&!w.stale&&w.assignments.night.includes(id)).map(w=>w.week).sort();
 const candidates=[...previous.assignments.morning].sort((a,b)=>{const x=history(a),y=history(b);return (x.at(-1)??'').localeCompare(y.at(-1)??'')||x.length-y.length||a.localeCompare(b);});
 const night=candidates[0],last=history(night).at(-1);
 if(candidates.some(id=>history(id).length===0))warnings.push('Adaylardan en az birinin geçmiş gece kaydı bilinmiyor; bu, hiç gece çalışmadığı anlamına gelmez. Bilinmeyen geçmiş öncelikli değerlendirilmiştir.');
 if(last&&(Date.parse(week)-Date.parse(last))/604800000<5)warnings.push('Geçiş kuralı nedeniyle beş hafta dolmadan gece tekrarı gerekiyor; iki sabah adayının geçmişini kontrol edin.');
 if(previous.status==='draft')warnings.push('Önceki hafta taslak; onay veya değişiklik sonrası bu planı yeniden doğrulayın.');
 return {plan:{week,status:'draft',partial:false,assignments:{morning:[...previous.assignments.evening],evening:[...previous.assignments.night,candidates[1]],night:[night]},note:'',stale:false},warnings};
}
export type Work={id:string;employeeId:string;start:number;end:number;date:string;source:string};
export function workIntervals(state:State):Work[]{
 const result:Work[]=[];
 for(const w of state.weeks)for(const s of shifts)for(const id of w.assignments[s])for(let d=0;d<5;d++){const date=addDays(w.week,d);if(state.leaves.some(l=>l.employeeId===id&&l.date===date))continue;result.push({id:`${w.week}:${s}:${id}:${d}`,employeeId:id,date,source:'Hafta içi',...interval(date,shiftTypes[s].start,shiftTypes[s].end)});}
 for(const a of state.weekends)result.push({id:a.id,employeeId:a.employeeId,date:a.date,source:'Hafta sonu',...interval(a.date,shiftTypes[a.shift].start,shiftTypes[a.shift].end)});
 for(const o of state.overtime)if(o.status!=='rejected')result.push({id:o.id,employeeId:o.employeeId,date:o.date,source:'Mesai',...interval(o.date,o.start,o.end)});
 return result;
}
export function conflicts(state:State):string[]{
 const work=workIntervals(state);const errors=new Set<string>();const name=(id:string)=>state.employees.find(e=>e.id===id)?.name??id;
 for(const employee of state.employees){const list=work.filter(w=>w.employeeId===employee.id).sort((a,b)=>a.start-b.start);const weeks=new Map<string,number>();
 for(let i=0;i<list.length;i++){const a=list[i];const prev=list[i-1];if(prev&&a.start<prev.end)errors.add(`${employee.name}: ${a.date} çalışma saatleri çakışıyor.`);else if(prev&&(a.start-prev.end)/3600000<state.settings.minRestHours)errors.add(`${employee.name}: ${a.date} dinlenme süresi ${state.settings.minRestHours} saatten az.`);
 // Split midnight-crossing work by local calendar date, including week boundaries.
 let cursor=a.start;while(cursor<a.end){const date=new Date(cursor+10800000).toISOString().slice(0,10);const boundary=Date.parse(addDays(date,1)+'T00:00:00+03:00');const end=Math.min(a.end,boundary);const key=monday(date);weeks.set(key,(weeks.get(key)??0)+(end-cursor)/3600000);cursor=end;}
 }
 if(state.settings.maxWeeklyHours!==null)for(const [week,h] of weeks)if(h>state.settings.maxWeeklyHours)errors.add(`${employee.name}: ${week} haftasında ${h} saat, belirlenen haftalık sınırı aşıyor.`);
 }
 for(const leave of state.leaves){const t=interval(leave.date,'00:00','00:00');if(work.some(w=>w.employeeId===leave.employeeId&&w.start<t.end&&w.end>t.start))errors.add(`${name(leave.employeeId)}: ${leave.date} izin ve çalışma çakışıyor.`);}
 return [...errors];
}
export function coverage(state:State,week:string):string[]{const warnings:string[]=[];const plan=state.weeks.find(w=>w.week===week);
 if(plan&&!plan.partial)for(let d=0;d<5;d++)for(const s of shifts){const date=addDays(week,d);const available=plan.assignments[s].filter(id=>!state.leaves.some(l=>l.employeeId===id&&l.date===date));if(available.length<shiftTypes[s].count)warnings.push(`${date} ${shiftTypes[s].label}: izin nedeniyle ${shiftTypes[s].count-available.length} kişi eksik.`);}
 for(const d of [5,6])for(const s of shifts){const date=addDays(week,d);const count=state.weekends.filter(a=>a.date===date&&a.shift===s).length;const missing=state.settings.weekendMinimum[s]-count;if(missing>0)warnings.push(`${date} ${shiftTypes[s].label}: ${missing} kişi eksik.`);}
 return warnings;
}
export function proposeLeaves(state:State,week:string):{leaves:Leave[];warnings:string[]}{
 const result=state.leaves.filter(l=>l.date>=week&&l.date<=addDays(week,6));const additions:Leave[]=[];const warnings:string[]=[];const used=new Set(result.filter(l=>[addDays(week,5),addDays(week,6)].includes(l.date)).map(l=>l.employeeId));
 for(const d of [5,6]){const date=addDays(week,d),target=d===5?state.settings.saturdayLeaves:state.settings.sundayLeaves;let count=result.filter(l=>l.date===date).length;
 const candidates=state.employees.filter(e=>e.active&&!used.has(e.id)&&!state.weekends.some(a=>a.date===date&&a.employeeId===e.id)).sort((a,b)=>{
 const rank=(id:string)=>{const past=state.leaves.filter(l=>l.employeeId===id&&l.date<week);const last=past.filter(l=>l.date>=addDays(week,-7)).find(l=>[5,6].includes((new Date(l.date+'T00:00:00Z').getUTCDay()+6)%7));const same=past.filter(l=>new Date(l.date).getUTCDay()===(d===5?6:0)).length;return [last&&new Date(last.date).getUTCDay()===(d===5?0:6)?0:1,same,past.length];};const x=rank(a.id),y=rank(b.id);return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]||a.id.localeCompare(b.id);});
 for(const e of candidates){if(count>=target)break;const leave={id:`auto-${date}-${e.id}`,employeeId:e.id,date,reason:'Hafta sonu izin önerisi',manual:false};if(conflicts({...state,leaves:[...state.leaves,...additions,leave]}).length>conflicts({...state,leaves:[...state.leaves,...additions]}).length)continue;additions.push(leave);used.add(e.id);count++;}if(count<target)warnings.push(`${date}: ${target-count} izin önerisi için uygun kişi bulunamadı.`);
 }
 return {leaves:additions,warnings};
}
export function proposeWeekend(state:State,week:string):{assignments:Weekend[];warnings:string[]}{
 const plan=state.weeks.find(w=>w.week===week);if(!plan||plan.partial)throw Error('Hafta sonu için önce tam hafta içi planını kaydedin.');
 const baseErrors=new Set(conflicts(state));if(baseErrors.size)throw Error('Önce mevcut çalışma/izin çakışmalarını düzeltin.');
 const slots:{date:string;shift:Shift}[]=[];for(const d of [5,6])for(const s of shifts){const date=addDays(week,d);const existing=state.weekends.filter(a=>a.date===date&&a.shift===s).length;for(let i=existing;i<state.settings.weekendMinimum[s];i++)slots.push({date,shift:s});}
 if(slots.length>20)throw Error('Tek hesaplamada en fazla 20 eksik hafta sonu pozisyonu desteklenir.');
 let best:Weekend[]=[];let visits=0;
 function search(index:number,added:Weekend[]){if(++visits>12000)return;if(added.length>best.length)best=[...added];if(index===slots.length||best.length===slots.length)return;
 const slot=slots[index];const candidates=state.employees.filter(e=>e.active).sort((a,b)=>{const score=(id:string)=>{const historical=state.weekends.filter(w=>w.employeeId===id&&w.date<slot.date).length;const planned=added.filter(w=>w.employeeId===id).length;const workload=workIntervals({...state,weekends:[...state.weekends,...added]}).filter(w=>w.employeeId===id&&w.date>=week&&w.date<=addDays(week,6)).reduce((n,w)=>n+(w.end-w.start)/3600000,0);const overtime=state.overtime.filter(o=>o.employeeId===id&&o.status==='approved').reduce((n,o)=>n+(interval(o.date,o.start,o.end).end-interval(o.date,o.start,o.end).start)/3600000,0);return (plan!.assignments[slot.shift].includes(id)?0:100)+planned*20+workload+historical+overtime/8;};return score(a.id)-score(b.id)||a.id.localeCompare(b.id);});
 for(const e of candidates){const assignment={id:`weekend-${slot.date}-${slot.shift}-${e.id}`,week,...slot,employeeId:e.id};if([...state.weekends,...added].some(a=>a.date===slot.date&&a.shift===slot.shift&&a.employeeId===e.id))continue;const next=[...added,assignment];if(conflicts({...state,weekends:[...state.weekends,...next]}).length)continue;search(index+1,next);if(best.length===slots.length)return;}
 search(index+1,added);
 }
 search(0,[]);const result={...state,weekends:[...state.weekends,...best]};return {assignments:best,warnings:[...coverage(result,week),...(visits>12000?['Arama sınırına ulaşıldı; bulunan güvenli kısmi plan gösteriliyor.']:[])]};
}
