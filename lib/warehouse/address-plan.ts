import {table,numberValue,type Matrix} from './files';
import {normalize,floorOf,rackOf,type Address} from './types';
export const planAddressKey=(warehouse:string,address:string)=>JSON.stringify([warehouse.trim(),address.trim().toUpperCase().replace(/\./g,'-')]);
export function parseAddressPlan(matrix:Matrix,warehouse:string):Address[]{
 if(!warehouse.trim())throw Error('Adres planının ait olduğu ZLX deposunu seçin.');
 const t=table(matrix,['Adres','Kat','RotaSira','IkmalKaynagi']);const result=new Map<string,Address>();
 for(const [i,r] of t.rows.entries()){if(!r.some(v=>String(v??'').trim()))continue;const get=(c:string)=>String(t.get(r,c)??'').trim();const address=get('Adres').replace(/\./g,'-').toUpperCase();if(!address)throw Error(`Plan satırı ${i+2}: adres eksik.`);const replenishment=normalize(get('IkmalKaynagi'));if(!['0','1'].includes(replenishment))throw Error(`Plan satırı ${i+2}: IkmalKaynagi 0 veya 1 olmalı.`);
 const route=numberValue(t.get(r,'RotaSira'),`Plan satırı ${i+2}: rota`);const active=get('Aktif');if(active&&!['evet','hayir','1','0','true','false','aktif','pasif'].includes(normalize(active)))throw Error('Geçersiz Aktif alanı.');
 const a:Address={warehouse:warehouse.trim(),address,floor:get('Kat')||floorOf(address),zone:get('Zone'),rack:rackOf(address),type:get('AdresSinifi'),route,replenishment:replenishment==='1',planSource:get('Kaynak'),active:!['hayir','0','false','pasif'].includes(normalize(active))};const key=planAddressKey(warehouse,address);const prior=result.get(key);if(prior&&JSON.stringify(prior)!==JSON.stringify(a))throw Error(`${address}: çelişen plan kayıtları.`);result.set(key,a);
 }if(!result.size)throw Error('Adres planı boş.');return [...result.values()];
}
