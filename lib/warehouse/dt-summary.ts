export function dtSummary(items:ReadonlyArray<{dt:string;quantity:number}>){
 const summarize=(rows:typeof items)=>({quantity:rows.reduce((sum,row)=>sum+row.quantity,0),count:new Set(rows.map(row=>row.dt)).size});
 return [{label:'Nakillenecek ürün adedi',...summarize(items)},...['DT00','DTARZ','DTOPS'].map(prefix=>({label:prefix,...summarize(items.filter(row=>row.dt.toUpperCase().startsWith(prefix)))}))];
}

export const dtPeriods={all:'Tümü',past:'Geçmiş',today:'Bugün',tomorrow:'Yarın',future:'Daha ileri',unknown:'Tarihi eksik'} as const;
export type DTPeriod=keyof typeof dtPeriods;
const day=86400000;
export function dtPeriodsFor<T extends {due:number;quantity:number;dt:string}>(rows:T[],now:number){
 // Deadlines and the current day use the same Turkish UTC+03 calendar as dtDeadline.
 const today=Math.floor((now+3*3600000)/day);
 const groups:Record<DTPeriod,T[]>={all:rows,past:[],today:[],tomorrow:[],future:[],unknown:[]};
 for(const row of rows){
  const offset=Math.floor((row.due+3*3600000)/day)-today;
  const period=!row.due?'unknown':offset<0?'past':offset===0?'today':offset===1?'tomorrow':'future';
  groups[period].push(row);
 }
 return groups;
}
export function dtNotice(groups:Record<DTPeriod,readonly unknown[]>){
 if(groups.today.length)return '';
 if(groups.unknown.length)return 'Bugün için tarihi doğrulanmış DT yok. Tarihi eksik kayıtları kontrol edin.';
 return groups.tomorrow.length||groups.future.length?'Bugün DT yok.':'Bugün ve ileri tarihlerde adetli DT yok.';
}
