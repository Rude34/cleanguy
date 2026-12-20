'use client';
import type {SavedReport,ReportKind} from '../../lib/warehouse/storage';
import { storageKind, type FloorMode, type MergeMode } from '../../lib/warehouse/merge-mode';
import Link from 'next/link';
import {within,validRange} from '@/lib/warehouse/merge-mode';
import QuantityRange from './QuantityRange';
import Publish from './Publish';
import WarehouseBrand from './WarehouseBrand';
import {CalendarDays,Layers3,ArrowLeft,LogOut,GitMerge,MapPin,Clock3,ArrowLeftRight,FileSpreadsheet,ChartNoAxesCombined} from 'lucide-react';
import TransferPanel from './TransferPanel';
import AltPanel from './AltPanel';
import DTPanel from './DTPanel';
import AddressAvailability from './AddressAvailability';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, rackOf, type Address, type Analysis } from '../../lib/warehouse/types';
import { transferColumns, staffRows, matchesAddressGroup } from '../../lib/warehouse/consolidation';
import DataTable, { type Column } from './DataTable';
const columns:Column[]=[...transferColumns,{key:'sourceKind',label:'Kaynak türü'},{key:'targetKind',label:'Hedef türü'},{key:'sourceFloor',label:'Kaynak kat'},{key:'targetFloor',label:'Hedef kat'}];
export default function WarehouseClient({addressPlan,initialReports,selectedKind,onBack,dailyUpload,uploadError,uploading}:{addressPlan:Address[];initialReports:SavedReport[];selectedKind:ReportKind|'daily';dailyUpload:(file:File)=>void;uploadError:string;uploading:boolean;onBack:()=>void}){
 const [tab,setTab]=useState<'plans'|'alt'|'addresses'|'dt'|'transfers'|'team'|'daily'>(selectedKind==='stock'?'plans':selectedKind);
 const [visited,setVisited]=useState({addresses:false,alt:selectedKind==='alt',dt:selectedKind==='dt',transfers:selectedKind==='transfers'||selectedKind==='daily'});
 function selectTab(next:typeof tab){setTab(next);if(next!=='plans')setVisited(v=>({...v,[next==='team'||next==='daily'?'transfers':next]:true}));}
 const [floorMode,setFloorMode]=useState<FloorMode>('all');
 const [range,setRange]=useState({min:'',max:''});
 const [mergeMode,setMergeMode]=useState<MergeMode>('all');
 const [analysis,setAnalysis]=useState<Analysis|null>(null);
 const [busy,setBusy]=useState('');const [error,setError]=useState('');const [filename,setFilename]=useState('');
 const [,setSheets]=useState<string[]>([]);const [,setSheet]=useState('');
 const [search,setSearch]=useState('');const [floor,setFloor]=useState('');const [addressGroup,setAddressGroup]=useState('');
 const worker=useRef<Worker|null>(null);const serial=useRef(0);
 const callbacks=useRef(new Map<number,{resolve:(v:unknown)=>void;reject:(e:Error)=>void}>());
 useEffect(()=>{const w=new Worker(new URL('../../lib/warehouse/warehouse.worker.ts',import.meta.url),{type:'module'});worker.current=w;const pending=callbacks.current;
 w.onmessage=e=>{const task=pending.get(e.data.id);if(task){pending.delete(e.data.id);if(e.data.error)task.reject(new Error(e.data.error));else task.resolve(e.data.result);}};
 w.onerror=()=>{for(const task of pending.values())task.reject(new Error('Analiz motoru durdu. Sayfayı yeniden açın.'));pending.clear();};
 return()=>{w.terminate();worker.current=null;for(const task of pending.values())task.reject(new Error('İşlem kapatıldı.'));pending.clear();};},[]);
 const request=useCallback(<T,>(action:string,payload:unknown,transfer:Transferable[]=[]):Promise<T>=>new Promise((resolve,reject)=>{if(!worker.current)return reject(new Error('Analiz motoru hazır değil.'));const id=++serial.current;callbacks.current.set(id,{resolve:v=>resolve(v as T),reject});worker.current.postMessage({id,action,payload},transfer);}),[]);
 async function analyzeSheet(selected:string){const result=await request<Analysis>('stock',{sheet:selected,addresses:[],settings:{...DEFAULT_SETTINGS,mergeMode,floorMode}});setAnalysis(result);setSheets([]);setSearch('');setFloor('');setAddressGroup('');}
 async function changeMergeMode(next:MergeMode){if(busy)return;setBusy('Birleştirme türüne göre analiz ediliyor…');setError('');try{const result=await request<Analysis>('analyze',{addresses:[],settings:{...DEFAULT_SETTINGS,mergeMode:next,floorMode}});setAnalysis(result);setMergeMode(next);}catch(e){setError(e instanceof Error?e.message:'Analiz başarısız.');}finally{setBusy('');}}
 async function changeFloorMode(next:FloorMode){if(busy)return;setBusy('Kat kapsamına göre analiz ediliyor…');setError('');try{const result=await request<Analysis>('analyze',{addresses:[],settings:{...DEFAULT_SETTINGS,mergeMode,floorMode:next}});setAnalysis(result);setFloorMode(next);setFloor('');setAddressGroup('');}catch(e){setError(e instanceof Error?e.message:'Analiz başarısız.');}finally{setBusy('');}}
 async function upload(file:File,preferredSheet?:string){setBusy('Rapor analiz ediliyor…');setError('');setAnalysis(null);setSheets([]);setFilename(file.name);
 try{if(file.size>100*1024*1024)throw new Error('En fazla 100 MB dosya seçebilirsiniz.');const buffer=await file.arrayBuffer();const names=await request<string[]>('open',{buffer,name:file.name},[buffer]);if(preferredSheet&&names.includes(preferredSheet))await analyzeSheet(preferredSheet);else if(names.length===1)await analyzeSheet(names[0]);else{setSheets(names);setSheet(names[0]??'');}}
 catch(e){setError(e instanceof Error?e.message:'Dosya okunamadı.');}finally{setBusy('');}}
 useEffect(()=>{const report=initialReports.find(r=>r.kind==='stock');const timer=setTimeout(()=>{if(report)void upload(report.file,report.sheet);},0);return()=>clearTimeout(timer);
 // Reports are immutable for this mounted workspace; changing the selection remounts it.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[initialReports]);

 const plans=useMemo(()=>{const q=search.trim().toLocaleLowerCase('tr-TR');return (analysis?.plans??[]).filter(p=>validRange(range)&&within(p.sourceStock,range)&&(!floor||p.sourceFloor===floor||p.targetFloor===floor)&&matchesAddressGroup(p,addressGroup)&&(!q||[p.source,p.target,p.sku,p.name].some(v=>v.toLocaleLowerCase('tr-TR').includes(q)))).map(p=>({...p,sourceKind:storageKind(p.source),targetKind:storageKind(p.target)}));},[analysis,search,floor,addressGroup,range]);
 const groupOptions=useMemo(()=>[...new Set((analysis?.positions??[]).filter(p=>p.quantity>0&&(!floor||p.floor===floor)).map(p=>rackOf(p.address)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr',{numeric:true})),[analysis,floor]);
 const groupStock=useMemo(()=>{const positions=(analysis?.positions??[]).filter(p=>p.quantity>0&&(!floor||p.floor===floor)&&rackOf(p.address)===addressGroup);return {addresses:new Set(positions.map(p=>p.key)).size,quantity:positions.reduce((n,p)=>n+p.quantity,0)};},[analysis,floor,addressGroup]);
 const owners=useMemo(()=>new Set(plans.map(p=>JSON.stringify([p.warehouse,p.merchant]))).size,[plans]);
 async function download(){if(!plans.length)return;setBusy('Excel hazırlanıyor…');setError('');try{
 const rows=staffRows(plans).map((r,i)=>({...r,'Kaynak türü':storageKind(plans[i].source),'Hedef türü':storageKind(plans[i].target),'Kaynak kat':plans[i].sourceFloor,'Hedef kat':plans[i].targetFloor,...(owners>1?{'Depo':plans[i].warehouse,'Satıcı':plans[i].merchant}:{})}));
 const buffer=await request<ArrayBuffer>('export',{rows});const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=document.createElement('a');a.href=url;a.download=`stok-birlestirme-${floorMode}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(e){setError(e instanceof Error?e.message:'Excel oluşturulamadı.');}finally{setBusy('');}}
 return <div className="wm wm-consolidation hb-warehouse"><main className="wm-main"><header className="wm-header"><Link href="/warehouse-management" className="wm-workspace-brand"><WarehouseBrand/></Link><div className="wm-header-actions"><button className="wm-secondary" onClick={onBack}><ArrowLeft size={16}/> Rapor merkezi</button><button className="wm-icon" aria-label="Çıkış yap" title="Çıkış yap" onClick={async()=>{const r=await fetch('/api/warehouse/session',{method:'DELETE'});if(r.ok)location.reload();else setError('Oturum kapatılamadı.');}}><LogOut size={18}/></button></div></header><div className="wm-content">
 <nav className="wm-tabs" aria-label="Depo görünümleri"><button disabled={!initialReports.some(r=>r.kind==='stock')} aria-pressed={tab==='plans'} onClick={()=>selectTab('plans')}><GitMerge size={18}/>Birleştirme önerileri</button><button disabled={!analysis} aria-pressed={tab==='addresses'} onClick={()=>selectTab('addresses')}><MapPin size={18}/>Boş adresler</button><button disabled={!initialReports.some(r=>r.kind==='dt')} aria-pressed={tab==='dt'} onClick={()=>selectTab('dt')}><Clock3 size={18}/>DT takip</button><button disabled={!initialReports.some(r=>r.kind==='transfers')} aria-pressed={tab==='transfers'} onClick={()=>selectTab('transfers')}><ArrowLeftRight size={18}/>Transfer hareketleri</button><button disabled={!initialReports.some(r=>r.kind==='transfers')} aria-pressed={tab==='team'} onClick={()=>selectTab('team')}><ChartNoAxesCombined size={18}/>Nakil ekibi raporu</button><button aria-pressed={tab==='alt'} onClick={()=>selectTab('alt')}><Layers3 size={18}/>Alt-Kat-Sum Analizi</button><button aria-pressed={tab==='daily'} onClick={()=>selectTab('daily')}><CalendarDays size={18}/>Günlük Rapor</button></nav><div className="wm-page-heading"><span className="wm-eyebrow">DÜZCE DEPO ANALİZİ</span><h1>{tab==='daily'?'Günlük Rapor':tab==='alt'?'Alt-Kat-Sum Analizi':tab==='plans'?'Birleştirme önerileri':tab==='dt'?'DT takip':tab==='transfers'?'Transfer hareketleri':tab==='team'?'Nakil ekibi raporu':'Boş adresler'}</h1>{tab==='plans'&&<p>Az stoklu adresleri birleştir, depoda yer aç. Kat ve adres türüne göre nakil planını seç.</p>}
 </div>{tab!=='alt'&&tab!=='daily'&&<div className="wm-report-chips" aria-label="Yüklü raporlar">{initialReports.map(r=><span key={r.kind} title={`${r.file.name} · ${new Date(r.savedAt).toLocaleString('tr-TR')}`}><FileSpreadsheet size={14}/>{r.kind==='stock'?'ZLX stok':r.kind==='alt'?'Alt-Kat-Sum':r.kind==='dt'?'DT stok detay':'Transfer hareketleri'}<i/> Hazır</span>)}</div>}

 {tab!=='daily'&&tab!=='team'&&tab!=='transfers'&&initialReports.map(r=>r.kind==='transfers'&&!!r.skipped&&<p key={r.kind} className="wm-notice" role="status">Transfer raporunda {r.skipped} hatalı satır atlandı. <button className="wm-link-button" onClick={()=>selectTab('transfers')}>Ayrıntıları göster</button></p>)}
 {tab==='plans'&&analysis&&!busy&&mergeMode==='all'&&floorMode==='all'&&<Publish analysis={analysis} plan={addressPlan} loaded={initialReports.find(r=>r.kind==='stock')!.savedAt}/>}
 {busy&&<p role="status">{busy}</p>}{error&&<p role="alert" className="wm-error">{error}</p>}
 {tab==='daily'&&<section className="daily-upload">
 <label className="wm-secondary"><FileSpreadsheet size={18}/>Transfer hareketleri yükle<input type="file" accept=".xlsx,.xls,.csv" disabled={uploading} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)dailyUpload(file);}}/></label>
 <span>{uploading?'Dosya kontrol ediliyor…':initialReports.find(r=>r.kind==='transfers')?.file.name??'Günlük özeti hazırlamak için Transfer Hareketleri raporunu seçin.'}</span>
 {uploadError&&<p className="wm-error" role="alert">{uploadError}</p>}</section>}
 <div hidden={(tab!=='transfers'&&tab!=='team'&&tab!=='daily')||(tab==='daily'&&uploading)}>{visited.transfers&&<TransferPanel addressPlan={addressPlan} mode={tab==='daily'?'daily':tab==='team'?'team':'transfers'} initialReport={initialReports.find(r=>r.kind==='transfers')}/>}</div>
 <div hidden={tab!=='alt'}>{visited.alt&&<AltPanel reports={initialReports} ready={!!analysis} request={request}/>}</div>
 <div hidden={tab!=='dt'}>{visited.dt&&<DTPanel initialReport={initialReports.find(r=>r.kind==='dt')} analysis={analysis} active={tab==='dt'}/>}</div>
 <div hidden={tab!=='addresses'}>{visited.addresses&&<AddressAvailability key={filename+String(analysis?.rowCount??0)} analysis={analysis} defaultPlan={addressPlan}/>}</div>
 {tab==='plans'&&analysis&&<><div className="wm-summary wm-plan-metrics">{[[analysis.rowCount,'Rapor satırı'],[plans.length,'Nakil önerisi'],[plans.reduce((n,p)=>n+p.moved,0),'Taşınacak adet'],[plans.reduce((n,p)=>n+p.freed,0),'Boşalabilecek adres']].map(([value,label])=><div key={label}><span>{label}</span><strong>{Number(value).toLocaleString('tr-TR')}</strong></div>)}</div>
 <div className="wm-filters"><label>Kat kapsamı<select value={floorMode} disabled={!!busy} onChange={e=>void changeFloorMode(e.target.value as FloorMode)}><option value="all">Tümü</option><option value="same">Aynı kat içinde</option><option value="cross">Katlar arası (KAT0 ↔ Zemin)</option><option value="lower-to-ground">Yalnız KAT0 → Zemin</option><option value="ground-to-lower">Yalnız Zemin → KAT0</option></select></label><label>Birleştirme türü<select value={mergeMode} disabled={!!busy} onChange={e=>void changeMergeMode(e.target.value as MergeMode)}><option value="all">Tümü</option><option value="rack">Raf → Raf</option><option value="pallet">Palet → Palet</option><option value="mixed">Raf ↔ Palet</option><option value="rack-to-pallet">Yalnız Raf → Palet</option><option value="pallet-to-rack">Yalnız Palet → Raf</option></select></label><QuantityRange value={range} change={setRange}/><label>Adres / SKU / ürün<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Ara…"/></label><label>Kat (kaynak veya hedef)<select value={floor} onChange={e=>{setFloor(e.target.value);setAddressGroup('');}}><option value="">Tüm katlar</option><option>KAT0</option><option>Zemin</option></select></label><label>Adres grubu (kaynak veya hedef)<select value={addressGroup} onChange={e=>setAddressGroup(e.target.value)}><option value="">Tüm adres grupları</option>{groupOptions.map(g=><option key={g}>{g}</option>)}</select></label></div>
 {addressGroup&&<p>{addressGroup}: raporda {groupStock.addresses.toLocaleString('tr-TR')} dolu adres, {groupStock.quantity.toLocaleString('tr-TR')} adet stok. Listede yalnızca birleştirmeye uygun nakiller gösterilir; stok bulunması tek başına nakil önerisi oluşturmaz.</p>}
 <details className="wm-rules"><summary>Öneriler nasıl hesaplanır?</summary><p>{floorMode==='same'?'Yalnız aynı kattaki kaynak ve hedefler eşleştirilir.':floorMode==='all'?'Aynı kat ve katlar arası öneriler birlikte gösterilir.':'Bu liste yalnız iki katta ortak SKU’su bulunan, seçili yönde az stoktan çok stoğa taşınabilecek ürünleri gösterir.'} Raf/palet seçimi de uygulanır. Her kapsam ayrı bir alternatif plandır; nakiller yapıldıktan sonra güncel rapor yükleyin.</p>
 <p>Rezerve stok bulunan kaynak adresler ve operasyon alanları hariçtir. Hedef adresin fiziksel kapasitesini nakil öncesinde kontrol edin. Rapor anlıktır; yeni işlem öncesinde güncel rapor yükleyin.</p>
 </details>
 {analysis.warnings.filter(w=>!w.startsWith('Boş adres')).map(w=><p key={w} role="status">{w}</p>)}
 <button className="wm-primary" disabled={!!busy||!plans.length} onClick={()=>void download()}>Personel Excel’ini indir ({plans.length})</button>

 <details className="wm-rules"><summary>Excel çıktısı ve stok miktarları</summary><p>Excel sütunları: Kaynak adres · Ürün adedi · Hedef adres · Hedefteki ürün adedi · SKU · Ürün · Kaynak türü · Hedef türü · Kaynak kat · Hedef kat. Seçtiğiniz filtrelerdeki tüm öneriler aktarılır.</p>
 <p>Hedefteki ürün adedi, aynı SKU’nun rapordaki stok miktarıdır; diğer önerilerin henüz yapılmamış nakilleri bu sayıya eklenmez. Tablo sayfa başına 50 öneri gösterir.</p>{owners>1&&<p>Farklı stok sahiplerinin karışmaması için Excel çıktısına depo ve satıcı bilgileri eklenir.</p>}</details>
 <DataTable key={`${range.min}|${range.max}|${search}|${floor}|${addressGroup}|${mergeMode}|${floorMode}`} rows={plans} columns={columns} searchable={false} label={floorMode==='same'?'Aynı kat birleştirmeleri':floorMode==='all'?'Tüm birleştirme önerileri':'Katlar arası birleştirme önerileri'}/>
 </>}
 </div></main></div>;
}
