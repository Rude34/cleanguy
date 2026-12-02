import {planAddressKey} from './address-plan';
import { floorOf, rackOf, type Analysis, type Address } from './types';

// A zero SKU row does not mean an empty address if another SKU/owner has stock.
export function emptyAddresses(analysis: Analysis, masters: Address[], fullReport: boolean) {
 const occupied=new Set(analysis.filled.map(a=>planAddressKey(a.warehouse,a.address)));
 const depots=new Set(analysis.positions.map(a=>a.warehouse));
 const explicit=new Map<string,Address>();
 for(const p of analysis.positions)if(p.active&&p.quantity===0&&!occupied.has(planAddressKey(p.warehouse,p.address)))explicit.set(planAddressKey(p.warehouse,p.address),p);
 const result=new Map<string,Address>(masters.length?[]:explicit);
 if(fullReport)for(const a of masters)if(a.active&&depots.has(a.warehouse)&&!occupied.has(planAddressKey(a.warehouse,a.address)))result.set(planAddressKey(a.warehouse,a.address),a);
 return [...result].map(([key,a])=>({key,warehouse:a.warehouse,address:a.address,active:a.active,zone:a.zone,type:a.type,route:a.route,replenishment:a.replenishment?'İkmal kaynağı':'Toplama / depolama',floor:a.floor||floorOf(a.address),rack:rackOf(a.address),quantity:0,reserved:0,skus:0,evidence:explicit.has(key)?'Raporda 0 adet':'Tam adres listesi karşılaştırması'})).sort((a,b)=>(a.route??Infinity)-(b.route??Infinity)||a.address.localeCompare(b.address,'tr',{numeric:true}));
}
