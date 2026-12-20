'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import WarehouseBrand from './WarehouseBrand';
import {CloudUpload,FileSpreadsheet,ArrowRight,ShieldCheck,HardDrive,Check,LoaderCircle,X,Clock3} from 'lucide-react';
import type {Address} from '../../lib/warehouse/types';
import {loadReports,saveReports,mergeReports,type SavedReport} from '../../lib/warehouse/storage';
import {reportFileError,appendReportFiles} from '../../lib/warehouse/report-file';
import {request} from '../nakil/request';
import type {Snapshot} from '../../lib/warehouse/nakil';
import WarehouseClient from './WarehouseClient';
const titles={alt:'Alt-Kat-Sum Analizi',stock:'ZLX stok / birleştirme / boş adresler',dt:'DT takip',transfers:'Transfer hareketleri'};
export default function ReportEntry({addressPlan}:{addressPlan:Address[]}){
 const [shareNotice,setShareNotice]=useState('');
 const uploadLock=useRef(false);const activeWorker=useRef<Worker|null>(null);
 useEffect(()=>()=>activeWorker.current?.terminate(),[]);
 const picker=useRef<HTMLInputElement>(null);const [pending,setPending]=useState<File[]>([]);const [dragging,setDragging]=useState(false);const [stage,setStage]=useState('Kayıtlı raporlar okunuyor…');
 function choose(files:FileList|null){if(busy||!files?.length)return;try{setPending(appendReportFiles(pending,Array.from(files)));setError('');}catch(e){setError((e as Error).message);}}


 const [daily,setDaily]=useState(false);const [reports,setReports]=useState<SavedReport[]>([]);const [selected,setSelected]=useState<SavedReport|null>(null);const [busy,setBusy]=useState(true);const [error,setError]=useState('');
 useEffect(()=>{let alive=true;loadReports().then(r=>{if(alive)setReports(r);}).catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setBusy(false);});return()=>{alive=false;};},[]);
 async function upload(files:File[],dailyUpload=false){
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
 if(dailyUpload&&detected.kind!=='transfers')throw Error('Günlük Rapor için Transfer Hareketleri dosyasını seçin.');
 incoming.push({...detected,file,savedAt:new Date().toISOString()});
 }
 const next=mergeReports(reports,incoming);
 setStage('Raporlar bu cihazda saklanıyor…');await saveReports(incoming);
 const stock=incoming.find(r=>r.kind==='stock');
 if(stock){
   setStage('ZLX sonuçları nakil ekibine aktarılıyor…');
   try{
     const data=await new Promise<Snapshot>((resolve,reject)=>{
       processingWorker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data.result);
       processingWorker.onerror=()=>reject(Error('Ekip listesi hazırlanamadı.'));
       processingWorker.postMessage({id:files.length+1,action:'snapshot',payload:{plan:addressPlan,loaded:stock.savedAt}});
     });
     await request(true,'publish',{data});
     setShareNotice('');
   }catch(e){
     setShareNotice('ZLX bu cihaza kaydedildi ancak ekip listesi güncellenemedi. '+(e instanceof Error?e.message:'')+' Sorunu giderdikten sonra ZLX dosyasını yeniden yükleyin.');
   }
 }
 setReports(next);if(dailyUpload){setDaily(true);return;}setPending([]);setSelected(incoming.find(r=>r.kind==='alt')??incoming.find(r=>r.kind==='stock')??incoming[0]);
 }catch(e){setError(e instanceof Error?e.message:'Raporlar yüklenemedi. Tekrar deneyebilirsin.');}
 finally{w?.terminate();activeWorker.current=null;uploadLock.current=false;setBusy(false);}}
 if(selected||daily)return <WarehouseClient key={daily?'daily'+(reports.find(r=>r.kind==='transfers')?.savedAt??''):selected?.savedAt} addressPlan={addressPlan} initialReports={reports} selectedKind={daily?'daily':selected!.kind} dailyUpload={file=>void upload([file],true)} shareNotice={shareNotice} uploadError={error} uploading={busy} onBack={()=>{setSelected(null);setDaily(false);setError('');}}/>;

 return <div className="report-entry hb-warehouse" onDragOver={e=>e.preventDefault()} onDrop={e=>e.preventDefault()}>
 <header className="re-header"><Link href="/warehouse-management" className="re-brand"><WarehouseBrand/></Link><span className="re-header-label">Rapor merkezi</span><Link className="daily-open" href="/warehouse-management/ekip">Nakil ekibi</Link><button className="daily-open" disabled={busy} onClick={()=>{setError('');setDaily(true);}}>Günlük Rapor</button><span className="re-local"><ShieldCheck size={16}/> Excel dosyaları bu cihazda saklanır</span></header>
 <main className="re-main">{shareNotice&&<p role="alert">{shareNotice}</p>}<div className="re-intro"><span className="re-eyebrow">DÜZCE DEPO OPERASYONLARI</span><h1>Raporunu yükle, işe başla.</h1><p>Alt-Kat-Sum için ZLX ve Stok Detay raporlarını birlikte seç. Stok Detay alırken taşıma birimlerini gösterme (Hayır).</p></div>
 <section className="re-upload-card" aria-labelledby="upload-title" aria-busy={busy}><div className="re-card-heading"><CloudUpload size={19}/><h2 id="upload-title">Rapor yükle</h2><span>Excel & CSV</span></div><div className="re-card-body">
 <input ref={picker} className="re-file-input" type="file" multiple aria-label="Rapor dosyası seç" accept=".xlsx,.xls,.csv" disabled={busy} onChange={e=>{choose(e.target.files);e.target.value='';}}/>
 <button type="button" className={`re-dropzone ${dragging?'is-dragging':''} ${pending.length?'has-file':''}`} disabled={busy} onClick={()=>picker.current?.click()} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect=busy?'none':'copy';if(!busy)setDragging(true);}} onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))setDragging(false);}} onDrop={e=>{e.preventDefault();setDragging(false);choose(e.dataTransfer.files);}}>
 <span className="re-cloud">{busy?<LoaderCircle className="re-spin" size={48}/>:pending.length?<FileSpreadsheet size={48}/>:<CloudUpload size={58} strokeWidth={1.5}/>}</span>
 <span className="re-drop-title">{busy?'Rapor hazırlanıyor':pending.length?`${pending.length} rapor hazır`:'Raporlarını buraya sürükle'}</span><span className="re-drop-sub">{busy?stage:pending.length?'Yeni dosya eklemek için tıkla veya sürükle':'veya dosya seçmek için tıkla'}</span><span className="re-formats">.XLSX · .XLS · .CSV <span>Dosya başına 100 MB · En fazla 4 rapor</span></span>
 </button>
 {pending.map((file,index)=><div className="re-selected" key={file.name+index}><FileSpreadsheet size={23}/><div><span title={file.name}>{file.name}</span><small>{(file.size/1024/1024).toLocaleString('tr-TR',{maximumFractionDigits:2})} MB · Yüklemeye hazır</small></div><button aria-label={`${file.name} dosyasını kaldır`} disabled={busy} onClick={()=>{setPending(prev=>prev.filter((_,i)=>i!==index));setError('');}}><X size={18}/></button></div>)}
 <div className="re-benefits"><div><span className="re-mini-icon"><HardDrive size={20}/></span><div><h3>Bir kez yükle</h3><p>Tarayıcıyı kapatsan da raporun burada kalır.</p></div></div><div><span className="re-mini-icon"><Check size={20}/></span><div><h3>Otomatik tanıma</h3><p>Dosyana uygun analiz ekranı kendiliğinden açılır.</p></div></div></div>
 {error&&<div className="re-error" role="alert">{error}</div>}
 <button className="re-submit" disabled={busy||!pending.length} onClick={()=>void upload(pending)}>{busy?<LoaderCircle size={19} className="re-spin"/>:<CloudUpload size={19}/>} {busy?'Hazırlanıyor…':'Raporları yükle ve analize geç'}{!busy&&<ArrowRight size={19}/>}</button>
 <p className="re-upload-note" role="status">{busy?stage:pending.length?'Her türden bir rapor seçebilirsin. Aynı türün önceki kaydı güncellenir.':'ZLX, stok detay ve transfer raporlarını birlikte seçebilirsin.'}</p>
 <div className="re-privacy"><ShieldCheck size={15}/><span>Excel dosyaları bu tarayıcıda kalır. Yeni ZLX yüklediğinde adres ve birleştirme sonuçları otomatik olarak nakil ekibine iletilir. Tam depo raporunu kullan.</span></div></div></section>
 <section className="re-saved"><div className="re-section-heading"><div><h2>Kaldığın yerden devam et</h2><p>Her rapor türünün en son yüklediğin dosyası.</p></div><span>{reports.length} rapor</span></div>
 <div className="re-saved-grid">{(['stock','dt','alt','transfers'] as const).map(kind=>{const r=reports.find(p=>p.kind===kind);return <article className={`re-report ${r?'is-ready':''}`} key={kind}><div className="re-report-top"><span className="re-report-icon"><FileSpreadsheet size={22}/></span><span className="re-badge">{r?'Kayıtlı':'Henüz yüklenmedi'}</span></div><h3>{kind==='stock'?'ZLX stok raporu':titles[kind]}</h3><p className="re-report-description">{kind==='stock'?'Birleştirme ve boş adres analizi':kind==='alt'?'Adres sayımı ve stok denkleştirme':kind==='dt'?'Kardeş adresler ve kalan nakil süresi':'Çalışan özeti ve transfer dökümü'}</p>{r?<><p className="re-filename" title={r.file.name}>{r.file.name}</p><p className="re-date"><Clock3 size={13}/>{new Date(r.savedAt).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'})}</p><button disabled={busy} onClick={()=>setSelected(r)}>Raporu aç<ArrowRight size={16}/></button></>:<p className="re-report-empty">Raporunu yukarıdaki alandan ekleyebilirsin.</p>}</article>;})}</div></section>
 <footer className="re-footer">Hepsiburada <span>Düzce Depo raporları · Bu cihaz ve tarayıcıya özel</span></footer></main></div>;
}
