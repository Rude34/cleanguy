'use client';
import {ChevronDown,ChevronRight,Download,FileSpreadsheet} from 'lucide-react';
import {Fragment,useEffect,useMemo,useState} from 'react';
import {actions,altSheets,evaluate,type Decision,type Product} from '../../lib/warehouse/alt-result';
import type {SavedReport} from '../../lib/warehouse/storage';
import {normalize} from '../../lib/warehouse/types';

type Props={reports:SavedReport[];ready:boolean;request:<T>(action:string,payload:unknown,transfer?:Transferable[])=>Promise<T>};
function timestamp(r:SavedReport){
 const m=r.file.name.match(/(?:^|\D)(20\d{2})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(?!\d)/);
 return m?m[3]+'.'+m[2]+'.'+m[1]+' '+m[4]+':'+m[5]+':'+m[6]:null;
}
export default function AltPanel({reports,ready,request}:Props){
 const zlx=reports.find(r=>r.kind==='stock'),alt=reports.find(r=>r.kind==='alt');
 const [items,setItems]=useState<Product[]|null>(null),[error,setError]=useState('');
 const [decisions,setDecisions]=useState(new Map<string,Decision>());
 const [search,setSearch]=useState(''),[filter,setFilter]=useState(''),[open,setOpen]=useState(''),[page,setPage]=useState(0);
 useEffect(()=>{
  if(!ready||!alt)return;
  let live=true;
  void alt.file.arrayBuffer().then(buffer=>live?request<Product[]>('alt',{buffer,name:alt.file.name,sheet:alt.sheet},[buffer]):null)
   .then(data=>{if(live)setItems(data);}).catch(e=>{if(live)setError(e.message);});
  return()=>{live=false;};
 },[ready,alt,request]);
 const rows=useMemo(()=>items?.map(p=>evaluate(p,decisions.get(p.sku)))??[],[items,decisions]);
 const q=normalize(search);
 const filtered=rows.filter(p=>(!q||normalize(p.sku+' '+p.name).includes(q))&&(!filter||p.suggestions.has(filter)));
 const visible=filter&&open?rows.filter(p=>p.sku===open||(!q||normalize(p.sku+' '+p.name).includes(q))&&p.suggestions.has(filter)):filtered;
 const last=Math.max(0,Math.ceil(visible.length/50)-1),current=Math.min(last,page);
 if(!alt||!zlx)return <p>Rapor merkezinden { !alt&&!zlx?'ZLX ve Stok Detay raporlarını':!alt?'Stok Detay raporunu':'ZLX raporunu'} yükleyin. Stok Detay için “Taşıma birimlerini görüntüle” seçeneğini “Hayır” olarak ayarlayın.</p>;
 const dates=[zlx,alt].map(r=>timestamp(r));
 const total=(key:string)=>rows.reduce((n,r)=>n+(r.suggestions.get(key)??0),0);
 const metrics=[['Toplam SKU',rows.length],['Toplam stok adedi',rows.reduce((n,p)=>n+p.physical+p.virtual,0)],['Kardeş adresi bulunanlar',rows.filter(r=>r.addresses.length).length],['Denkleştirilebilir adet',total('Denkleştirilebilir')],['DEPO-HASARLI önerisi',total('DEPO-HASARLI')],['KAYIP önerisi',total('KAYIP')]];
 async function download(){
  try{
   const result=await request<ArrayBuffer>('export-report',{sheets:altSheets(filtered)});
   const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([result],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));link.download='alt-kat-sum.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }catch(e){setError((e as Error).message);}
 }
 return <section className="alt-panel">
 <div className="alt-sources">{[zlx,alt].map((r,i)=><span key={r.kind} title={r.file.name}><FileSpreadsheet size={15}/>{i?'Stok Detay':'ZLX'} · Yükleme {new Date(r.savedAt).toLocaleString('tr-TR')}{dates[i]&&' · Rapor '+dates[i]}</span>)}</div>
 {(!dates[0]||!dates[1]||dates[0]!==dates[1])&&<p className="alt-warning">{dates.every(Boolean)?'Raporlar farklı zamanlarda alınmış.':'Dosya adlarından iki raporun alınma zamanı doğrulanamadı.'} Karar vermeden önce stokların güncelliğini kontrol edin.</p>}
 {error&&<p role="alert" className="wm-error">{error}</p>}
 {!items&&!error&&ready&&<p role="status">Alt-Kat-Sum analiz ediliyor…</p>}
 {items&&<><div className="wm-summary wm-plan-metrics">{metrics.map(([label,n])=><div key={label}><span>{label}</span><strong>{n.toLocaleString('tr-TR')}</strong></div>)}</div>
 <p>ZLX adreslerini kontrol edip her ürün için Evet veya Hayır seçin. Kararlar bu ekranda kalır, çıkmadan önce Excel’e aktarın.</p>
 <div className="wm-filters"><label>SKU / ürün adı<input placeholder="Ara…" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);setOpen('');}}/></label><label>Önerilen işlem<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);setOpen('');}}><option value="">Tümü</option>{actions.map(a=><option key={a}>{a}</option>)}</select></label><button className="wm-primary" disabled={!filtered.length} onClick={()=>void download()}><Download size={16}/>Excel’e aktar ({filtered.length})</button></div>
 <div className="wm-table-card"><div className="wm-table-scroll"><table><thead><tr>{['SKU','Ürün Açıklaması','Alt-Kat-Sum Adedi','Kardeş Adresler','Sistemsel Stok','Önerilen İşlem'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
 {visible.slice(current*50,current*50+50).map(p=>{
  const expanded=open===p.sku;
  function update(value?:Decision){
   setDecisions(previous=>{
    const next=new Map(previous);
    if(value)next.set(p.sku,value);else next.delete(p.sku);
    return next;
   });
  }
  return <Fragment key={p.sku}><tr className="alt-row" onClick={()=>setOpen(expanded?'':p.sku)}>
  <td><button aria-expanded={expanded}>{expanded?<ChevronDown size={16}/>:<ChevronRight size={16}/>} {p.sku}</button></td><td>{p.name||'—'}</td><td>{p.physical+p.virtual}<small>Fiziksel {p.physical} · Sanal {p.virtual}</small></td>
  <td>{p.addresses.slice(0,3).map(d=><div key={d.address}>{d.address}</div>)}{!p.addresses.length?'—':p.addresses.length>3?'+'+(p.addresses.length-3)+' adres':''}</td><td>{p.addresses.slice(0,3).map(d=><div key={d.address}>{d.stock}</div>)}{!p.addresses.length&&'—'}</td><td>{[...p.suggestions].map(([action,n])=><span className="alt-status" data-action={action} key={action}>{action} · {n}</span>)}</td></tr>
  {expanded&&<tr><td colSpan={6} className="alt-detail"> {filter&&!p.suggestions.has(filter)&&<p>İşlem değişti. Satırı kapattığınızda filtre yeniden uygulanır.</p>}<p>{[p.barcode,p.zone,p.category,p.status].filter(Boolean).join(' · ')}</p>
  {p.ambiguous?<p>Birden fazla depo veya satıcı var. Tek depo ve satıcı için ZLX yükleyin.</p>:<>
  {!p.addresses.length?<p>ZLX’te uygun kardeş adres bulunamadı.</p>:<div className="alt-counts">
   <div><span>ZLX adresi</span><span>Sistemsel stok</span></div>
   {p.addresses.map(d=><div key={d.address}><span>{d.address}</span><span>{d.stock} adet</span></div>)}
  </div>}
  {p.physical>0&&<div className="alt-decision" role="group" aria-label="Denkleştirme oluyor mu?">
   <span>Denkleştirme oluyor mu?</span>
   {(['Evet','Hayır'] as const).map(answer=><button key={answer} type="button" aria-pressed={p.answer===answer}
    onClick={()=>update(p.answer===answer?undefined:{answer})}>{answer}</button>)}
   {p.answer==='Evet'&&p.physical>1&&<label>Denkleştirilecek adet
    <input type="number" min={1} max={p.physical} step={1} value={p.balance||''}
     onChange={e=>{const n=e.target.valueAsNumber;if(!e.target.value||Number.isSafeInteger(n)&&n>0&&n<=p.physical)update({answer:'Evet',quantity:n});}}/>
   </label>}
   <span role="status">{p.summary}</span>
  </div>}
  </>}{p.virtual>0&&<p>{p.virtual} adet sanal stok nakil ve denkleştirme dışında tutuldu.</p>}</td></tr>}
  </Fragment>;
 })}</tbody></table></div>
 {!visible.length&&<p>{rows.length?'Filtreye uygun ürün yok.':'Alt-Kat-Sum’da pozitif stok bulunamadı.'}</p>}
 <div className="wm-pagination"><button disabled={!current} onClick={()=>setPage(current-1)}>Önceki</button><span>{current+1} / {last+1}</span><button disabled={current>=last} onClick={()=>setPage(current+1)}>Sonraki</button></div></div></>}
 </section>;
}
