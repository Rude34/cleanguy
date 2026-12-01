import { addressKey, floorOf, rackOf, type Analysis, type Address } from './types';

// A zero SKU row does not mean an empty address if another SKU/owner has stock.
export function emptyAddresses(analysis: Analysis, masters: Address[], fullReport: boolean) {
 const occupied=new Set(analysis.filled.map(a=>a.key));
 const depots=new Set(analysis.positions.map(a=>a.warehouse));
 const explicit=new Map<string,Address>();
 for(const p of analysis.positions)if(p.active&&p.quantity===0&&!occupied.has(p.key))explicit.set(p.key,p);
 const result=new Map<string,Address>(explicit);
 if(fullReport)for(const a of masters)if(a.active&&depots.has(a.warehouse)&&!occupied.has(addressKey(a.warehouse,a.address)))result.set(addressKey(a.warehouse,a.address),a);
 return [...result].map(([key,a])=>({key,warehouse:a.warehouse,address:a.address,active:a.active,zone:a.zone,type:a.type,floor:floorOf(a.address),rack:rackOf(a.address),quantity:0,reserved:0,skus:0,evidence:explicit.has(key)?'Raporda 0 adet':'Tam adres listesi karşılaştırması'}));
}

// Infer only internal gaps in the final numeric segment of an observed address
// series. Never infer floors, aisles, shelf levels or endpoints that were not seen.
export function inferredEmptyAddresses(analysis: Analysis) {
 const series=new Map<string,{warehouse:string;prefix:string;width:number;min:number;max:number;seen:Set<number>}>();
 for(const p of analysis.positions){
  if(!/^(?:0DZC[1-4]-|0DZC-BLK-|DZC-\d+-|0[FGH][1-7]-|0?UR\d+-)/i.test(p.address))continue;
  const m=p.address.match(/^(.*-)(\d+)$/);if(!m)continue;
  const n=Number(m[2]);if(!Number.isSafeInteger(n))continue;
  const key=JSON.stringify([p.warehouse,m[1]]);const s=series.get(key);
  if(s){s.min=Math.min(s.min,n);s.max=Math.max(s.max,n);s.seen.add(n);s.width=Math.min(s.width,m[2].length);}else series.set(key,{warehouse:p.warehouse,prefix:m[1],width:m[2].length,min:n,max:n,seen:new Set([n])});
 }
 const rows:Array<{warehouse:string;address:string;floor:string;rack:string;quantity:string;evidence:string}>=[];
 for(const s of series.values()){
  if(s.seen.size<2)continue;
  for(let n=s.min+1;n<s.max;n++){
   if(s.seen.has(n))continue;
   if(rows.length===10000)return {rows,truncated:true};
   const address=s.prefix+String(n).padStart(s.width,'0');
   rows.push({warehouse:s.warehouse,address,floor:floorOf(address),rack:rackOf(address),quantity:'Bilinmiyor',evidence:'Numara aralığından tahmin — yerinde doğrulanmalı'});
  }
 }
 return {rows,truncated:false};
}
