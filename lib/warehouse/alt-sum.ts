import {numberValue,table,type Matrix} from './files';
import {normalize,rackOf,type StockRow} from './types';

export type Item={sku:string;name:string;physical:number;virtual:number;barcode:string;zone:string;status:string;category:string};
const join=(a:string,b:string)=>[...new Set([...a.split(' · '),b].filter(Boolean))].join(' · ');
export function parseAlt(matrix:Matrix){
 const t=table(matrix,['Lokasyon','HB SKU','Stok Tipi','Stok']);
 const items=new Map<string,Item>();
 for(const [i,r] of t.rows.entries()){
  if(normalize(t.get(r,'Lokasyon'))!=='altkatsum')continue;
  const get=(key:string)=>String(t.get(r,key)??'').trim();
  const label='Satır '+(i+t.rowIndex+2);
  const qty=numberValue(t.get(r,'Stok'),label);
  if(!qty)continue;
  const sku=get('HB SKU').toUpperCase(),kind=normalize(get('Stok Tipi'));
  if(!sku||!Number.isSafeInteger(qty)||!['fizikselstok','sanalstok'].includes(kind))throw Error(label+': HB SKU, stok tipi veya adet geçersiz.');
  const item=items.get(sku)??{sku,name:'',physical:0,virtual:0,barcode:'',zone:'',status:'',category:''};
  item[kind==='fizikselstok'?'physical':'virtual']+=qty;
  item.name=join(item.name,get('Açıklama'));item.barcode=join(item.barcode,get('Barkod'));
  item.zone=join(item.zone,get('Zone'));item.status=join(item.status,get('Durum'));
  for(const c of ['Kategori','Alt Kategori','MalzemeKategori','MalzemeAltKategori','Ürün Kategorisi'])item.category=join(item.category,get(c));
  items.set(sku,item);
 }
 return [...items.values()];
}
export function matchAlt(items:Item[],rows:StockRow[]){
 const index=new Map(items.map(i=>[i.sku,{...i,locations:new Map<string,number>(),owners:new Set<string>()}]));
 for(const r of rows){
  const item=index.get(r.MalzemeSKU.toUpperCase());if(!item)continue;
  item.name ||= r.MalzemeAd;
  item.category=join(join(item.category,r.MalzemeKategori),r.MalzemeAltKategori);
  if(!r.quantity||normalize(r.BolgeTipi)!=='satilabilirdepoalani'||!rackOf(r.Adres)||/bpc|shopper|gecici|hasar|kayip|altkatsum|^dt|operasyon|karantina|sevkiyat/.test(normalize(r.AdresTipi))||/hasar|kayip|gecici|altkatsum/.test(normalize(r.Adres)))continue;
  item.owners.add(JSON.stringify([r.DepoKod,r.Mechant]));
  const address=r.Adres.toUpperCase();
  item.locations.set(address,(item.locations.get(address)??0)+r.quantity);
 }
 return [...index.values()].map(({locations,owners,...item})=>({...item,ambiguous:owners.size>1,
  addresses:[...locations].map(([address,stock])=>({address,stock})).sort((a,b)=>b.stock-a.stock||a.address.localeCompare(b.address))}));
}
export type Product=ReturnType<typeof matchAlt>[number];
