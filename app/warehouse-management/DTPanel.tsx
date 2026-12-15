'use client';
import {dtSummary,dtPeriodsFor,dtPeriods,dtNotice,type DTPeriod} from '../../lib/warehouse/dt-summary';
import type {SavedReport} from '../../lib/warehouse/storage';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {Analysis} from '../../lib/warehouse/types';
import {dtDeadline,dtRemaining,siblingAddresses,type DTItem} from '../../lib/warehouse/dt';
import DataTable from './DataTable';
import {dtSiblingColumns,dtSiblingCells} from '../../lib/warehouse/dt-view';

export default function DTPanel({analysis,active,initialReport}:{analysis:Analysis|null;active:boolean;initialReport?:SavedReport}){
 const [period,setPeriod]=useState<DTPeriod>('all');
 const [loaded,setLoaded]=useState(false);
 const [items,setItems]=useState<DTItem[]>([]);const [sheets,setSheets]=useState<string[]>([]);const [sheet,setSheet]=useState('');const [filename,setFilename]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [now,setNow]=useState(()=>Date.now());const [kind,setKind]=useState('');const [search,setSearch]=useState('');const [late,setLate]=useState(false);
 const worker=useRef<Worker|null>(null);const sequence=useRef(0);const tasks=useRef(new Map<number,{resolve:(v:unknown)=>void;reject:(e:Error)=>void}>());
 useEffect(()=>{const w=new Worker(new URL('../../lib/warehouse/warehouse.worker.ts',import.meta.url),{type:'module'});worker.current=w;const pending=tasks.current;w.onmessage=e=>{const t=pending.get(e.data.id);if(t){pending.delete(e.data.id);if(e.data.error)t.reject(Error(e.data.error));else t.resolve(e.data.result);}};w.onerror=()=>{for(const t of pending.values())t.reject(Error('DT dosyası işlenemedi.'));pending.clear();};return()=>{w.terminate();worker.current=null;for(const t of pending.values())t.reject(Error('İşlem kapatıldı.'));pending.clear();};},[]);
 useEffect(()=>{if(!active)return;const refresh=()=>{if(!document.hidden)setNow(Date.now());};const initial=setTimeout(refresh,0);const timer=setInterval(refresh,30000);document.addEventListener('visibilitychange',refresh);return()=>{clearTimeout(initial);clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};},[active]);
 function request<T>(action:string,payload:unknown):Promise<T>{return new Promise((resolve,reject)=>{if(!worker.current)return reject(Error('Dosya motoru hazır değil.'));const id=++sequence.current;tasks.current.set(id,{resolve:v=>resolve(v as T),reject});worker.current.postMessage({id,action,payload});});}
 async function readSheet(s:string){const data=await request<DTItem[]>('dt',{sheet:s});setItems(data);setLoaded(true);setPeriod('all');setSheets([]);setNow(Date.now());}
 async function upload(file:File,preferredSheet?:string){setBusy(true);setLoaded(false);setError('');setItems([]);setSheets([]);setFilename(file.name);try{if(file.size>100*1024*1024)throw Error('Dosya sınırı 100 MB.');const names=await request<string[]>('open',{buffer:await file.arrayBuffer(),name:file.name});if(preferredSheet&&names.includes(preferredSheet))await readSheet(preferredSheet);else if(names.length===1)await readSheet(names[0]);else{setSheets(names);setSheet(names[0]??'');}}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 useEffect(()=>{const timer=setTimeout(()=>{if(initialReport)void upload(initialReport.file,initialReport.sheet);},0);return()=>clearTimeout(timer);
 // One immutable saved report is supplied per mounted workspace.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[initialReport]);
 const selected=items;
 const matched=!!analysis;
 const siblingMap=useMemo(()=>{const map=new Map<string,ReturnType<typeof siblingAddresses>>();if(analysis&&matched)for(const sku of new Set(selected.map(p=>p.sku)))map.set(sku,siblingAddresses(analysis,sku));return map;},[analysis,matched,selected]);
 const matching=useMemo(()=>selected.filter(p=>(!kind||p.kind===kind)&&(!search||[p.dt,p.sku,p.name].some(v=>v.toLocaleLowerCase('tr-TR').includes(search.toLocaleLowerCase('tr-TR'))))).map(p=>{const due=dtDeadline(p.date,15);const siblings=siblingMap.get(p.sku)??[];return {...p,due:due??0,deadline:due===null?'Bilinmiyor':new Date(due).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}),remaining:dtRemaining(due,now),...dtSiblingCells(siblings,matched),siblingCount:siblings.length};}).filter(p=>!late||(p.due>0&&p.due<=now)).sort((a,b)=>(a.due||Infinity)-(b.due||Infinity)),[selected,kind,search,now,siblingMap,matched,late]);
 const groups=useMemo(()=>dtPeriodsFor(matching,now),[matching,now]);
 const rows=groups[period];
 const notice=loaded&&!kind&&!search&&!late?dtNotice(groups):'';
 const overview=useMemo(()=>dtSummary(rows),[rows]);
 const siblingOwners=new Set(rows.flatMap(r=>(siblingMap.get(r.sku)??[]).map(p=>JSON.stringify([p.warehouse,p.merchant]))));
 const columns=dtSiblingColumns(rows.reduce((n,r)=>Math.max(n,r.siblingCount),0),siblingOwners.size>1);
 async function download(){setBusy(true);try{const buffer=await request<ArrayBuffer>('export',{rows:rows.map(r=>Object.fromEntries(columns.map(c=>[c.label,(r as unknown as Record<string,string|number>)[c.key]??''])))});const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=document.createElement('a');a.href=url;a.download='dt-nakil-takibi.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <section><div className="wm-summary wm-plan-metrics" aria-label="DT stok özeti">{overview.map(card=><div key={card.label}><span>{card.label}</span><strong>{card.quantity.toLocaleString('tr-TR')}</strong><small>{card.count.toLocaleString('tr-TR')} farklı DT{card.label==='Nakillenecek ürün adedi'?' · Toplam':' · Ürün adedi'}</small></div>)}</div><p className="wm-footnote">Kartlar aşağıdaki filtrelere göre listelenen fiziksel stokları gösterir.</p><h2>DT nakil takibi</h2><p>Yalnızca fiziksel stok sayılır; aynı DT/SKU’nun farklı tarih ve durum satırları korunur.</p><p>{filename}</p>{sheets.length>0&&<><select aria-label="DT çalışma sayfası" value={sheet} onChange={e=>setSheet(e.target.value)}>{sheets.map(s=><option key={s}>{s}</option>)}</select><button disabled={busy} onClick={async()=>{setBusy(true);try{await readSheet(sheet);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>DT raporunu oku</button></>}
 <p>Filtreler son nakil gününe göredir. Raporun Tarih alanı DT oluşturulma günü kabul edilir. Son süre ertesi gün Türkiye saatiyle 15:00’dır; raporu tekrar yüklemek süreyi sıfırlamaz. Tarih eksikse süre hesaplanmaz. Saat Türkiye saatidir; sayaç 30 saniyede güncellenir, stoklar otomatik yenilenmez.</p><p>Şimdi: {new Date(now).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p>
 {busy&&<p role="status">İşleniyor…</p>}{error&&<p role="alert">{error}</p>}

 {!analysis&&<p>Kardeş adresleri bulmak için yukarıdan ZLX raporunu da yükleyin. DT süreleri ZLX olmadan hesaplanır.</p>}{analysis&&<p>DT HB SKU ile ZLX MalzemeSKU otomatik karşılaştırılır. Adresler satılabilir, operasyon dışı ve pozitif stoklu konumlardır. Birden fazla depo/satıcı eşleşirse ayırt etmek için ek sütunlar gösterilir; nakilden önce DT ile aynı depo ve stok sahibine ait olduğunu kontrol edin.</p>}
 <div className="wm-filters"><label>DT / SKU / ürün ara<input value={search} onChange={e=>setSearch(e.target.value)}/></label><label>DT kaynağı<select value={kind} onChange={e=>setKind(e.target.value)}><option value="">Tümü</option><option>Mal kabul</option><option>İade</option><option>İptal / Alt-Kat-Sum</option></select></label><label className="wm-check"><input type="checkbox" checked={late} onChange={e=>setLate(e.target.checked)}/>Yalnızca gecikenler</label></div>
 {loaded&&<><div className="dt-periods" role="group" aria-label="Son nakil gününe göre filtrele">
 {(Object.keys(dtPeriods) as DTPeriod[]).map(key=>{
  const list=groups[key];
  if(key==='unknown'&&!list.length&&period!=='unknown')return null;
  return <button type="button" key={key} aria-pressed={period===key} onClick={()=>setPeriod(key)}>
   <span>{dtPeriods[key]}</span>
   <span>{new Set(list.map(r=>r.dt)).size} DT · {list.reduce((n,r)=>n+r.quantity,0).toLocaleString('tr-TR')} adet</span>
  </button>;
 })}
 </div>
 {notice&&<p role="status" className="wm-notice">{notice}</p>}
 {!rows.length&&!notice&&<p role="status" className="wm-notice">Seçilen filtrelere uygun DT yok.</p>}</>}
 <p>{new Set(rows.map(p=>p.dt)).size} DT · {rows.reduce((n,p)=>n+p.quantity,0).toLocaleString('tr-TR')} adet · {rows.filter(p=>p.due>0&&p.due<=now).length} geciken satır · {rows.filter(p=>!p.due).length} tarihi eksik satır</p><button disabled={busy||!rows.length} onClick={()=>void download()}>DT listesini Excel indir</button><DataTable key={period} rows={rows} columns={columns} searchable={false} label="DT nakil listesi"/>
 </section>;
}
