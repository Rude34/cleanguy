'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {CloudUpload,FileSpreadsheet,ArrowRight,ShieldCheck,HardDrive,Check,LoaderCircle,X,Layers3,Clock3} from 'lucide-react';
import type {Address} from '../../lib/warehouse/types';
import {loadReports,saveReports,mergeReports,type SavedReport} from '../../lib/warehouse/storage';
import {reportFileError,appendReportFiles} from '../../lib/warehouse/report-file';
import WarehouseClient from './WarehouseClient';
const titles={stock:'ZLX stok / birleştirme / boş adresler',dt:'DT takip',transfers:'Transfer hareketleri'};
export default function ReportEntry({addressPlan}:{addressPlan:Address[]}){
 const uploadLock=useRef(false);const activeWorker=useRef<Worker|null>(null);
 useEffect(()=>()=>activeWorker.current?.terminate(),[]);
 const picker=useRef<HTMLInputElement>(null);const [pending,setPending]=useState<File[]>([]);const [dragging,setDragging]=useState(false);const [stage,setStage]=useState('Kayıtlı raporlar okunuyor…');
 function choose(files:FileList|null){if(busy||!files?.length)return;try{setPending(appendReportFiles(pending,Array.from(files)));setError('');}catch(e){setError((e as Error).message);}}


 const [reports,setReports]=useState<SavedReport[]>([]);const [selected,setSelected]=useState<SavedReport|null>(null);const [busy,setBusy]=useState(true);const [error,setError]=useState('');
 useEffect(()=>{let alive=true;loadReports().then(r=>{if(alive)setReports(r);}).catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setBusy(false);});return()=>{alive=false;};},[]);
 async function upload(files:File[]){
 if(busy||uploadLock.current)return;
 uploadLock.current=true;setBusy(true);setError('');let w:Worker|null=null;
 try{
 const issue=reportFileError(files);if(issue)throw Error(issue);
 w=new Worker(new URL('../../lib/warehouse/warehouse.worker.ts',import.meta.url),{type:'module'});activeWorker.current=w;const processingWorker=w;
 const incoming:SavedReport[]=[];
 for(const [index,file] of files.entries()){
 setStage(`${index+1}/${files.length} rapor kontrol ediliyor: ${file.name}`);
 const buffer=await file.arrayBuffer();
 const detected=await new Promise<{kind:SavedReport['kind'];sheet:string}>((resolve,reject)=>{
 processingWorker.onmessage=e=>e.data.error?reject(Error(`${file.name}: ${e.data.error}`)):resolve(e.data.result);
 processingWorker.onerror=()=>reject(Error(`${file.name}: Dosya incelenemedi.`));
 processingWorker.postMessage({id:index+1,action:'detect',payload:{buffer,name:file.name}},[buffer]);});
 incoming.push({...detected,file,savedAt:new Date().toISOString()});
 }
 const next=mergeReports(reports,incoming);
 setStage('Raporlar bu cihazda saklanıyor…');await saveReports(incoming);
 setReports(next);setPending([]);setSelected(incoming.find(r=>r.kind==='stock')??incoming[0]);
 }catch(e){setError(e instanceof Error?e.message:'Raporlar yüklenemedi. Tekrar deneyebilirsin.');}
 finally{w?.terminate();activeWorker.current=null;uploadLock.current=false;setBusy(false);}}
 if(selected)return <WarehouseClient key={selected.savedAt+selected.kind} addressPlan={addressPlan} initialReports={reports} selectedKind={selected.kind} onBack={()=>setSelected(null)}/>;

 return <div className="report-entry" onDragOver={e=>e.preventDefault()} onDrop={e=>e.preventDefault()}>
 <header className="re-header"><Link href="/warehouse-management" className="re-brand"><span className="re-brand-icon"><Layers3 size={23}/></span><span>CleanGuy<span className="re-brand-light"> / Depo</span></span></Link><span className="re-header-label">Rapor merkezi</span><Link href="/warehouse-management/forklift">Forklift vardiyaları</Link><span className="re-local"><ShieldCheck size={16}/> Yalnızca bu cihazda saklanır</span></header>
 <main className="re-main"><div className="re-intro"><span className="re-eyebrow">DEPO OPERASYONLARI</span><h1>Raporunu yükle, işe başla.</h1><p>Stok, DT ve transfer raporların tek yerde. Üç raporu birlikte seç, tek seferde analize geç.</p></div>
 <section className="re-upload-card" aria-labelledby="upload-title" aria-busy={busy}><div className="re-card-heading"><CloudUpload size={19}/><h2 id="upload-title">Rapor yükle</h2><span>Excel & CSV</span></div><div className="re-card-body">
 <input ref={picker} className="re-file-input" type="file" multiple aria-label="Rapor dosyası seç" accept=".xlsx,.xls,.csv" disabled={busy} onChange={e=>{choose(e.target.files);e.target.value='';}}/>
 <button type="button" className={`re-dropzone ${dragging?'is-dragging':''} ${pending.length?'has-file':''}`} disabled={busy} onClick={()=>picker.current?.click()} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect=busy?'none':'copy';if(!busy)setDragging(true);}} onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))setDragging(false);}} onDrop={e=>{e.preventDefault();setDragging(false);choose(e.dataTransfer.files);}}>
 <span className="re-cloud">{busy?<LoaderCircle className="re-spin" size={48}/>:pending.length?<FileSpreadsheet size={48}/>:<CloudUpload size={58} strokeWidth={1.5}/>}</span>
 <span className="re-drop-title">{busy?'Rapor hazırlanıyor':pending.length?`${pending.length} rapor hazır`:'Raporlarını buraya sürükle'}</span><span className="re-drop-sub">{busy?stage:pending.length?'Yeni dosya eklemek için tıkla veya sürükle':'veya dosya seçmek için tıkla'}</span><span className="re-formats">.XLSX · .XLS · .CSV <span>Dosya başına 100 MB · En fazla 3 rapor</span></span>
 </button>
 {pending.map((file,index)=><div className="re-selected" key={file.name+index}><FileSpreadsheet size={23}/><div><span title={file.name}>{file.name}</span><small>{(file.size/1024/1024).toLocaleString('tr-TR',{maximumFractionDigits:2})} MB · Yüklemeye hazır</small></div><button aria-label={`${file.name} dosyasını kaldır`} disabled={busy} onClick={()=>{setPending(prev=>prev.filter((_,i)=>i!==index));setError('');}}><X size={18}/></button></div>)}
 <div className="re-benefits"><div><span className="re-mini-icon"><HardDrive size={20}/></span><div><h3>Bir kez yükle</h3><p>Tarayıcıyı kapatsan da raporun burada kalır.</p></div></div><div><span className="re-mini-icon"><Check size={20}/></span><div><h3>Otomatik tanıma</h3><p>Dosyana uygun analiz ekranı kendiliğinden açılır.</p></div></div></div>
 {error&&<div className="re-error" role="alert">{error}</div>}
 <button className="re-submit" disabled={busy||!pending.length} onClick={()=>void upload(pending)}>{busy?<LoaderCircle size={19} className="re-spin"/>:<CloudUpload size={19}/>} {busy?'Hazırlanıyor…':'Raporları yükle ve analize geç'}{!busy&&<ArrowRight size={19}/>}</button>
 <p className="re-upload-note" role="status">{busy?stage:pending.length?'Her türden bir rapor seçebilirsin. Aynı türün önceki kaydı güncellenir.':'ZLX, stok detay ve transfer raporlarını birlikte seçebilirsin.'}</p>
 <div className="re-privacy"><ShieldCheck size={15}/><span>Dosyaların sunucuya gönderilmez. Bu tarayıcıda saklanır; site verilerini temizlersen silinir.</span></div></div></section>
 <section className="re-saved"><div className="re-section-heading"><div><h2>Kaldığın yerden devam et</h2><p>Her rapor türünün en son yüklediğin dosyası.</p></div><span>{reports.length} rapor</span></div>
 <div className="re-saved-grid">{(['stock','dt','transfers'] as const).map(kind=>{const r=reports.find(p=>p.kind===kind);return <article className={`re-report ${r?'is-ready':''}`} key={kind}><div className="re-report-top"><span className="re-report-icon"><FileSpreadsheet size={22}/></span><span className="re-badge">{r?'Kayıtlı':'Henüz yüklenmedi'}</span></div><h3>{kind==='stock'?'ZLX stok raporu':titles[kind]}</h3><p className="re-report-description">{kind==='stock'?'Birleştirme ve boş adres analizi':kind==='dt'?'Kardeş adresler ve kalan nakil süresi':'Çalışan özeti ve transfer dökümü'}</p>{r?<><p className="re-filename" title={r.file.name}>{r.file.name}</p><p className="re-date"><Clock3 size={13}/>{new Date(r.savedAt).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'})}</p><button disabled={busy} onClick={()=>setSelected(r)}>Raporu aç<ArrowRight size={16}/></button></>:<p className="re-report-empty">Raporunu yukarıdaki alandan ekleyebilirsin.</p>}</article>;})}</div></section>
 <footer className="re-footer">CleanGuy Tech <span>Depo raporları · Bu cihaz ve tarayıcıya özel</span></footer></main></div>;
}
