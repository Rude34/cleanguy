import { compatibleStorage, compatibleFloors } from './merge-mode';
import { addressKey, normalize, rackOf, floorOf, typeOf, type Address, type Analysis, type Occupancy, type Plan, type Position, type Settings, type StockRow } from './types';

// All identities include the warehouse. Merchant stock is never mixed in a transfer.
export function analyze(rows: StockRow[], addresses: Address[], settings: Settings): Analysis {
  const masters = new Map(addresses.map(a => [addressKey(a.warehouse,a.address), a]));
  const aggregates = new Map<string, Position>();
  const occupied = new Map<string, Occupancy>();
  const skuSets = new Map<string, Set<string>>();
  const zones = new Map<string,number>();
  const skuSet = new Set<string>();
  let total=0, reserved=0;
  for (const row of rows) {
    const key=addressKey(row.DepoKod,row.Adres);
    const master=masters.get(key);
    const rule=settings.rules.find(r => row.Adres.toLocaleUpperCase('tr-TR').startsWith(r.prefix.toLocaleUpperCase('tr-TR')));
    const original: Address = master ?? {warehouse:row.DepoKod,address:row.Adres,floor:row.Kat,zone:row.Bolge,rack:rule?.rack || rackOf(row.Adres),type:rule?.type || row.AdresTipi,active:true};
    const meta: Address = {...original, floor:floorOf(row.Adres), rack:rackOf(row.Adres)||original.rack, type:typeOf(row.Adres,original.type)};
    const classification=master ? 'Adres listesi' : rule ? 'Kullanıcı kuralı' : 'Adres kodu / rapor';
    const identity=JSON.stringify([key,row.MalzemeSKU,row.Mechant,row.Bolge,row.BolgeTipi,row.BolgeGrubu]);
    const existing=aggregates.get(identity);
    if (existing) { existing.quantity+=row.quantity; existing.reserved+=row.reserved; }
    else aggregates.set(identity,{...meta,zone:row.Bolge,floor:meta.floor,key,sku:row.MalzemeSKU,name:row.MalzemeAd,merchant:row.Mechant,quantity:row.quantity,reserved:row.reserved,area:row.BolgeTipi,group:row.BolgeGrubu,classification});
    total+=row.quantity; reserved+=row.reserved;
    if(row.quantity>0) {
      skuSet.add(row.MalzemeSKU);
      const z=`${row.DepoKod} / ${row.Bolge || 'Bölge belirtilmedi'}`;
      zones.set(z,(zones.get(z)??0)+row.quantity);
      const address=occupied.get(key);
      if(address) {address.quantity+=row.quantity;address.reserved+=row.reserved;}
      else occupied.set(key,{...meta,key,quantity:row.quantity,reserved:row.reserved,skus:0,classification});
      const set=skuSets.get(key)??new Set<string>();set.add(row.MalzemeSKU);skuSets.set(key,set);
    }
  }
  for(const [key, value] of occupied) value.skus=skuSets.get(key)!.size;
  // Collapse metadata-split rows conservatively: inconsistent area/zone cannot yield plans.
  const positions=[...aggregates.values()];
  const {plans,candidates,counts,eligible}=buildPlans(positions,occupied,settings);
  const active=addresses.filter(a=>a.active);
  const empty=addresses.length?active.filter(a=>!occupied.has(addressKey(a.warehouse,a.address))):null;
  const occupiedKnown=active.filter(a=>occupied.has(addressKey(a.warehouse,a.address))).length;
  const unknownAddresses=[...occupied.keys()].filter(k=>!masters.has(k)).length;
  const warnings:string[]=[];
  if(!addresses.length) warnings.push('Boş adres ve doluluk oranı için geçerli adres listesi yükleyin.');
  if(addresses.length&&unknownAddresses) warnings.push(`${unknownAddresses} dolu adres, geçerli adres listesinde bulunmuyor. Liste kapsamını kontrol edin.`);
  if(settings.sellableOnly && positions.length && !positions.some(eligible)) warnings.push('Öneriye uygun satılabilir alan bulunamadı. BolgeTipi/BolgeGrubu değerleri ve ayarları kontrol edin.');
  if([...counts.values()].some(n=>n>1)) warnings.push('Aynı adres/SKU için çelişen bölge bilgileri var; bu satırlar nakil önerilerinden çıkarıldı.');
  return {total,reserved,uniqueSku:skuSet.size,filled:[...occupied.values()],empty,knownActive:active.length,occupiedKnown,unknownAddresses,positions,plans,candidates:candidates.size,freed:plans.reduce((n,p)=>n+p.freed,0),zones:[...zones].map(([name,quantity])=>({name,quantity})).sort((a,b)=>b.quantity-a.quantity),warnings,rowCount:rows.length};
}

export function buildPlans(positions:Position[],occupied:Map<string,Occupancy>,settings:Settings){
  const counts=new Map<string,number>();
  for(const p of positions) {const k=JSON.stringify([p.key,p.sku,p.merchant]);counts.set(k,(counts.get(k)??0)+1);}
  const eligible=(p:Position) => p.quantity>0 && p.active && counts.get(JSON.stringify([p.key,p.sku,p.merchant]))===1
    && (!settings.sellableOnly || [p.area,p.group].some(v=>normalize(v)==='satilabilirdepoalani'))
    && (!settings.excludeOperational || !/^(BPC|DT|SHOPPER)/i.test(p.address) && !/bpc|shopper|^dt$/.test(normalize(p.type)));
  const groups=new Map<string,Position[]>();
  for(const p of positions.filter(eligible)) {
    const group=JSON.stringify([p.warehouse,p.sku,p.merchant,settings.sameZone?p.zone:'']);
    const list=groups.get(group)??[];list.push(p);groups.set(group,list);
  }
  const plans:Plan[]=[];
  const used=new Set<string>();
  const candidates=new Set<string>();
  // Largest destination first; smallest sources first. Global address locks prohibit
  // using a destination as another plan's source (including mixed-SKU addresses).
  for(const group of [...groups.values()].sort((a,b)=>b.length-a.length || a[0].sku.localeCompare(b[0].sku))) {
    if(group.length<2) continue;
    candidates.add(JSON.stringify([group[0].warehouse,group[0].sku]));
    const ordered=[...group].sort((a,b)=>b.quantity-a.quantity || a.address.localeCompare(b.address));
    const movable=ordered.filter(p=>occupied.get(p.key)!.reserved===0&&p.quantity>=settings.min&&p.quantity<=settings.max);
    if(!movable.length)continue;
    const smallest=[...movable].sort((a,b)=>a.quantity-b.quantity);
    let minimumIndex=0;
    for(const target of ordered) {
      if(used.has(target.key)) continue;
      while(minimumIndex<smallest.length&&used.has(smallest[minimumIndex].key))minimumIndex++;
      if(minimumIndex===smallest.length)break;
      const free=target.capacity===undefined?Infinity:target.capacity-occupied.get(target.key)!.quantity;
      if(free<smallest[minimumIndex].quantity)continue;
      const sources=movable.filter(p=>compatibleFloors(p.floor,target.floor,settings.floorMode)&&compatibleStorage(p.address,target.address,settings.mergeMode)&&p.key!==target.key&&p.quantity<target.quantity&&!used.has(p.key))
        .sort((a,b)=>a.quantity-b.quantity||Number(b.zone===target.zone)-Number(a.zone===target.zone)||Number(b.rack===target.rack)-Number(a.rack===target.rack)||a.address.localeCompare(b.address));
      let targetQuantity=target.quantity;
      let addressQuantity=occupied.get(target.key)!.quantity;
      let hasPlan=false;
      for(const source of sources) {
        if(target.capacity!==undefined && addressQuantity+source.quantity>target.capacity) continue;
        const sourceAddress=occupied.get(source.key)!;
        // An address is freed only if this transfer removes ALL stock, any owner/SKU.
        const freed=sourceAddress.quantity===source.quantity&&sourceAddress.reserved===0?1:0;
        plans.push({id:`plan-${plans.length+1}`,priority:plans.length+1,warehouse:target.warehouse,sku:target.sku,name:target.name,merchant:target.merchant,source:source.address,target:target.address,zone:source.zone,rack:source.rack,sourceFloor:source.floor,targetFloor:target.floor,sourceStock:source.quantity,targetStock:targetQuantity,targetReportStock:target.quantity,reserved:occupied.get(target.key)!.reserved,moved:source.quantity,after:targetQuantity+source.quantity,freed,capacity:target.capacity===undefined?'Kapasite kontrolü gerekli':`Uygun • ${addressQuantity+source.quantity}/${target.capacity} adet`,proximity:source.zone===target.zone?(source.rack&&source.rack===target.rack?'Aynı bölge ve raf grubu':'Aynı bölge'):'Farklı bölge'});
        targetQuantity+=source.quantity;addressQuantity+=source.quantity;used.add(source.key);hasPlan=true;
      }
      if(hasPlan) used.add(target.key);
    }
  }
  return {plans,candidates,counts,eligible};
}
