import {normalize} from './types';
import {numberValue,type Matrix} from './files';
export type Transfer={id:string;merchant:string;depot:string;date:string;time:string;product:string;sku:string;source:string;target:string;quantity:number;employee:string};
const fields={merchant:'Merchant',depot:'Depo_Adi',date:'IslemTarihi',time:'Saat',product:'name',sku:'ProductSku',source:'kaynak_adres_sepet',target:'hedef_adres_sepet',quantity:'Miktar',employee:'Kullanici'};
export function parseTransfers(matrix:Matrix):Transfer[]{
 const index=matrix.slice(0,30).findIndex(r=>Object.values(fields).every(c=>r.some(v=>normalize(v)===normalize(c))));if(index<0)throw Error('Transfer raporu başlıkları bulunamadı.');const headers=matrix[index].map(normalize);const result:Transfer[]=[];
 for(const [i,r] of matrix.slice(index+1).entries()){if(!r.some(v=>String(v??'').trim()))continue;const get=(c:string)=>r[headers.indexOf(normalize(c))];const t=Object.fromEntries(Object.entries(fields).map(([k,c])=>[k,String(get(c)??'').trim()])) as unknown as Transfer;t.id=`transfer-${i}`;t.quantity=numberValue(get('Miktar'),`Satır ${index+i+2}`);
 const m=t.date.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);if(m)t.date=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(t.date)||!Number.isFinite(Date.parse(t.date))||new Date(t.date).toISOString().slice(0,10)!==t.date)throw Error(`Satır ${index+i+2}: geçersiz işlem tarihi.`);
 if(!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(t.time)||Number(t.time.split(':')[0])>23||Number(t.time.split(':')[1])>59)throw Error(`Satır ${index+i+2}: geçersiz saat.`);
 for(const key of ['depot','sku','source','target'] as const)if(!t[key])throw Error(`Satır ${index+i+2}: ${fields[key]} eksik.`);t.employee=t.employee||'Kullanıcı belirtilmemiş';result.push(t);
 }if(!result.length)throw Error('Transfer raporu boş.');return result;
}
export function employeeSummary(rows:Transfer[]){
 const map=new Map<string,{employee:string;lines:number;quantity:number;skus:Set<string>;days:Set<string>;routes:Set<string>}>();
 for(const r of rows){let item=map.get(r.employee);if(!item){item={employee:r.employee,lines:0,quantity:0,skus:new Set(),days:new Set(),routes:new Set()};map.set(r.employee,item);}item.lines++;item.quantity+=r.quantity;item.skus.add(r.sku);item.days.add(r.date);item.routes.add(JSON.stringify([r.depot,r.source,r.target]));}
 return [...map.values()].map(p=>({employee:p.employee,lines:p.lines,quantity:p.quantity,skuCount:p.skus.size,dayCount:p.days.size,routeCount:p.routes.size})).sort((a,b)=>b.quantity-a.quantity||a.employee.localeCompare(b.employee,'tr'));
}
