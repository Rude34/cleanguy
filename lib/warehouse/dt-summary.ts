export function dtSummary(items:ReadonlyArray<{dt:string;quantity:number}>){
 const summarize=(rows:typeof items)=>({quantity:rows.reduce((sum,row)=>sum+row.quantity,0),count:new Set(rows.map(row=>row.dt)).size});
 return [{label:'Nakillenecek ürün adedi',...summarize(items)},...['DT00','DTARZ','DTOPS'].map(prefix=>({label:prefix,...summarize(items.filter(row=>row.dt.toUpperCase().startsWith(prefix)))}))];
}
