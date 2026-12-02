import {canonicalAddress,type ClassifiedTransfer} from './team-report';
export const crewLabels={transport:'Nakil ekibi',forklift:'Forklift',unassigned:'Atanmamış'} as const;
export type Crew=keyof typeof crewLabels;
export type CrewAssignments=Record<string,'transport'|'forklift'>;
export const shifts=['00:00–08:00','08:00–16:00','16:00–00:00'] as const;
export function shiftOf(time:string){const hour=Number(time.split(':')[0]);return shifts[hour<8?0:hour<16?1:2];}
export function parseAssignments(value:string|null):CrewAssignments{
 if(!value)return {};const data:unknown=JSON.parse(value);if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Ekip ayarları okunamadı.');
 return Object.fromEntries(Object.entries(data).filter(([,v])=>v==='transport'||v==='forklift'));
}
export function crewOf(employee:string,assignments:CrewAssignments):Crew{return Object.hasOwn(assignments,employee)?assignments[employee]:'unassigned';}
export function crewReport(rows:ClassifiedTransfer[],assignments:CrewAssignments,byShift=false){
 const groups=new Map<string,{date:string;shift:string;crew:string;quantity:number;dtQuantity:number;lines:number;employees:Set<string>;dts:Set<string>;receipt:Set<string>;returns:Set<string>;ops:Set<string>}>();
 for(const r of rows){const crew=crewLabels[crewOf(r.employee,assignments)],shift=byShift?shiftOf(r.time):'Tüm vardiyalar';const key=JSON.stringify([r.date,shift,crew]);
 const g=groups.get(key)??{date:r.date,shift,crew,quantity:0,dtQuantity:0,lines:0,employees:new Set<string>(),dts:new Set<string>(),receipt:new Set<string>(),returns:new Set<string>(),ops:new Set<string>()};g.quantity+=r.quantity;g.lines++;g.employees.add(r.employee);
 if(r.kind==='receipt'||r.kind==='returns'||r.kind==='ops'){const dt=JSON.stringify([r.depot,r.merchant,canonicalAddress(r.source)]);g.dts.add(dt);g[r.kind].add(dt);g.dtQuantity+=r.quantity;}
 groups.set(key,g);
 }
 return [...groups.values()].map(g=>({date:g.date,shift:g.shift,crew:g.crew,quantity:g.quantity,dtQuantity:g.dtQuantity,lines:g.lines,employees:g.employees.size,dtCount:g.dts.size,receiptDT:g.receipt.size,returnDT:g.returns.size,opsDT:g.ops.size})).sort((a,b)=>a.date.localeCompare(b.date)||a.shift.localeCompare(b.shift)||a.crew.localeCompare(b.crew,'tr'));
}
export function crewTotals(rows:ClassifiedTransfer[],assignments:CrewAssignments){
 return (Object.keys(crewLabels) as Crew[]).map(crew=>{const selected=rows.filter(r=>crewOf(r.employee,assignments)===crew);const dtRows=selected.filter(r=>r.kind==='receipt'||r.kind==='returns'||r.kind==='ops');return {crew,label:crewLabels[crew],quantity:selected.reduce((n,r)=>n+r.quantity,0),dtQuantity:dtRows.reduce((n,r)=>n+r.quantity,0),dtCount:new Set(dtRows.map(r=>JSON.stringify([r.depot,r.merchant,canonicalAddress(r.source)]))).size,employees:new Set(selected.map(r=>r.employee)).size};});
}
