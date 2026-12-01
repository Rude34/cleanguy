import type { Position } from './types';
export function dtSiblingColumns(count:number,showOwners=false){
 const columns=[{key:'dt',label:'DT'},{key:'sku',label:'SKU'},{key:'name',label:'Ürün adı'},{key:'quantity',label:'DT adedi'}];
 for(let i=1;i<=Math.max(1,count);i++){
  columns.push({key:`address${i}`,label:`Kardeş Adresi ${i}`},{key:`stock${i}`,label:`Kardeş adresi adeti ${i}`});
  if(showOwners)columns.push({key:`owner${i}`,label:`Depo / satıcı ${i}`});
 }
 columns.push({key:'remaining',label:'Kalan süre'});return columns;
}
export function dtSiblingCells(siblings:Position[],hasReport:boolean){
 const cells:Record<string,string|number>={};
 siblings.forEach((p,i)=>{cells[`address${i+1}`]=p.address;cells[`stock${i+1}`]=p.quantity;cells[`owner${i+1}`]=`${p.warehouse} / ${p.merchant}`;});
 if(!siblings.length)cells.address1=hasReport?'Kardeş adres bulunamadı':'ZLX raporu yükleyin';
 return cells;
}
