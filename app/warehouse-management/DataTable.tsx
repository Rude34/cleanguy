'use client';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowDownUp, Search } from 'lucide-react';
export type DataRow=Record<string,string|number|boolean|undefined>;
export type Column={key:string;label:string};
export default function DataTable({rows,columns,onSelect,searchable=true,label='Kayıtlar'}:{rows:DataRow[];columns:Column[];onSelect?:(row:DataRow)=>void;searchable?:boolean;label?:string}) {
  const [search,setSearch]=useState('');const [sort,setSort]=useState('');const [asc,setAsc]=useState(true);const [page,setPage]=useState(0);
  const filtered=useMemo(()=>{
    const q=search.toLocaleLowerCase('tr-TR');const list=q?rows.filter(r=>columns.some(c=>String(r[c.key]??'').toLocaleLowerCase('tr-TR').includes(q))):rows;
    return sort?[...list].sort((a,b)=>{const x=a[sort],y=b[sort];const result=typeof x==='number'&&typeof y==='number'?x-y:String(x??'').localeCompare(String(y??''),'tr',{numeric:true});return asc?result:-result;}):list;
  },[rows,columns,search,sort,asc]);
  const pages=Math.max(1,Math.ceil(filtered.length/50));const current=Math.min(page,pages-1);
  return <section className="wm-table-card"><div className="wm-table-tools"><div><h3>{label}</h3><span>{filtered.length.toLocaleString('tr-TR')} kayıt</span></div>{searchable&&<label className="wm-search"><Search size={17}/><input aria-label={`${label} içinde ara`} placeholder="Tabloda ara…" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label>}</div><div className="wm-table-scroll"><table><thead><tr>{columns.map(c=><th key={c.key}><button onClick={()=>{setAsc(sort===c.key?!asc:true);setSort(c.key);}}>{c.label}<ArrowDownUp size={12}/></button></th>)}{onSelect&&<th>İşlem</th>}</tr></thead><tbody>{filtered.slice(current*50,(current+1)*50).map((row,index)=><tr key={String(row._key??row.id??index)}>{columns.map(c=><td key={c.key}>{typeof row[c.key]==='number'?Number(row[c.key]).toLocaleString('tr-TR'):String(row[c.key]??'—')}</td>)}{onSelect&&<td><button className="wm-link-button" onClick={()=>onSelect(row)}>İncele</button></td>}</tr>)}</tbody></table>{!filtered.length&&<div className="wm-empty">Bu görünümde gösterilecek kayıt yok.</div>}</div><div className="wm-pagination"><span>Sayfa {current+1} / {pages} · Sayfada en fazla 50 kayıt</span><button aria-label="Önceki sayfa" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button><button aria-label="Sonraki sayfa" disabled={current>=pages-1} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button></div></section>;
}
