import type {Transfer} from './transfers';
export const transferKinds={receipt:'Mal kabul → adres',returns:'İade → adres (DTARZ)',ops:'Alt-Kat-Sum → adres (DTOPS)',internal:'Depo içi taşıma',other:'Diğer / kontrol gerekli'} as const;
export type TransferKind=keyof typeof transferKinds;
export const canonicalAddress=(value:string)=>value.trim().toUpperCase().replace(/\./g,'-');
export function transferKind(row:Pick<Transfer,'source'|'target'>,addresses:ReadonlySet<string>):TransferKind{
 const source=canonicalAddress(row.source),target=canonicalAddress(row.target);
 if(source===target||!addresses.has(target))return 'other';
 if(source.startsWith('DTARZ'))return 'returns';
 if(source.startsWith('DTOPS'))return 'ops';
 if(source.startsWith('DT'))return 'receipt';
 return addresses.has(source)?'internal':'other';
}
export function periodRange(date:string,mode:'day'|'week'){
 const day=new Date(`${date}T00:00:00Z`);if(!Number.isFinite(day.getTime()))return {from:'',to:''};
 if(mode==='week')day.setUTCDate(day.getUTCDate()-((day.getUTCDay()+6)%7));
 const from=day.toISOString().slice(0,10);if(mode==='week')day.setUTCDate(day.getUTCDate()+6);
 return {from,to:day.toISOString().slice(0,10)};
}
export function shiftDate(date:string,days:number){const d=new Date(`${date}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
export type ClassifiedTransfer=Transfer & {kind:TransferKind;category:string};
export function summarizeTeam(rows:ClassifiedTransfer[]){
 const categories=(Object.keys(transferKinds) as TransferKind[]).map(kind=>{const selected=rows.filter(r=>r.kind===kind);return {kind,category:transferKinds[kind],quantity:selected.reduce((n,r)=>n+r.quantity,0),lines:selected.length,skuCount:new Set(selected.map(r=>r.sku)).size,employees:new Set(selected.map(r=>r.employee)).size};});
 const employees=new Map<string,{employee:string;receipt:number;returns:number;ops:number;internal:number;other:number;quantity:number;lines:number}>();
 const products=new Map<string,{sku:string;product:string;category:string;quantity:number;lines:number}>();
 const days=new Map<string,{date:string;receipt:number;returns:number;ops:number;internal:number;other:number;quantity:number;lines:number}>();
 for(const r of rows){
 const employee=employees.get(r.employee)??{employee:r.employee,receipt:0,returns:0,ops:0,internal:0,other:0,quantity:0,lines:0};employee[r.kind]+=r.quantity;employee.quantity+=r.quantity;employee.lines++;employees.set(r.employee,employee);
 const key=JSON.stringify([r.sku,r.category,r.merchant,r.depot]);const product=products.get(key)??{sku:r.sku,product:r.product,category:r.category,quantity:0,lines:0};product.quantity+=r.quantity;product.lines++;products.set(key,product);
 const day=days.get(r.date)??{date:r.date,receipt:0,returns:0,ops:0,internal:0,other:0,quantity:0,lines:0};day[r.kind]+=r.quantity;day.quantity+=r.quantity;day.lines++;days.set(r.date,day);
 }
 return {categories,employees:[...employees.values()].sort((a,b)=>b.quantity-a.quantity),products:[...products.values()].sort((a,b)=>b.quantity-a.quantity),days:[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)),quantity:rows.reduce((n,r)=>n+r.quantity,0),lines:rows.length,skuCount:new Set(rows.map(r=>r.sku)).size};
}
