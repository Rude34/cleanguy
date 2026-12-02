export type MergeMode='all'|'rack'|'pallet'|'mixed'|'rack-to-pallet'|'pallet-to-rack';
export const storageKind=(address:string):'Raf'|'Palet'=>/^(0F|0G|0H|UR)/i.test(address.trim())?'Raf':'Palet';
export function compatibleStorage(source:string,target:string,mode:MergeMode='all'){
 const s=storageKind(source),t=storageKind(target);
 return mode==='all'||(mode==='rack'&&s==='Raf'&&t==='Raf')||(mode==='pallet'&&s==='Palet'&&t==='Palet')||(mode==='mixed'&&s!==t)||(mode==='rack-to-pallet'&&s==='Raf'&&t==='Palet')||(mode==='pallet-to-rack'&&s==='Palet'&&t==='Raf');
}
export type FloorMode='all'|'same'|'cross'|'lower-to-ground'|'ground-to-lower';
export function compatibleFloors(source:string,target:string,mode:FloorMode='all'){
 return mode==='all'||(mode==='same'&&source===target)||(mode==='cross'&&source!==target)||(mode==='lower-to-ground'&&source==='KAT0'&&target==='Zemin')||(mode==='ground-to-lower'&&source==='Zemin'&&target==='KAT0');
}
