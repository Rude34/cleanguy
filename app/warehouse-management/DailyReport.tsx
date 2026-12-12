'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {canonicalAddress} from '../../lib/warehouse/team-report';
import type {Address} from '../../lib/warehouse/types';
import {Copy,Download,Printer,Save,RotateCcw} from 'lucide-react';
import {dailyDate,dailyDocument,drawDaily,summarizeDaily} from '../../lib/warehouse/daily-report';
import {shifts} from '../../lib/warehouse/shifts';
import type {Transfer} from '../../lib/warehouse/transfers';
import DataTable from './DataTable';

const columns=[
 {key:'time',label:'Saat'},{key:'sku',label:'SKU'},{key:'product',label:'Ürün'},
 {key:'source',label:'Kaynak'},{key:'target',label:'Hedef'},{key:'quantity',label:'Adet'},{key:'category',label:'İşlem'}
];
export default function DailyReport({items,dates,addressPlan}:{items:Transfer[];dates:string[];addressPlan:Address[]}){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const [date,setDate]=useState(()=>dates.includes(today)?today:dates[dates.length-1]);
 const [shift,setShift]=useState('');
 const addresses=useMemo(()=>new Set(addressPlan.filter(a=>a.active&&!/^(DT|BPC|SHOPPER)/i.test(a.address)).map(a=>canonicalAddress(a.address))),[addressPlan]);
 const summary=useMemo(()=>summarizeDaily(items,date,shift,addresses),[items,date,shift,addresses]);
 return <>
 <div className="wm-filters daily-filters">
  <label>Rapor tarihi<select value={date} onChange={e=>setDate(e.target.value)}>{dates.slice().reverse().map(d=><option key={d} value={d}>{dailyDate(d)}</option>)}</select></label>
  <label>Vardiya<select value={shift} onChange={e=>setShift(e.target.value)}><option value="">Tüm gün</option>{shifts.map(s=><option key={s}>{s}</option>)}</select></label>
  <p>{!dates.includes(today)&&'Dosyada bugüne ait kayıt yok. '}DT transferleri ve iki farklı aktif depo adresi arasındaki hareketler ayrı gösterilir.</p>
 </div>
 <DailyOutput key={date+shift} date={date} shift={shift} summary={summary}/>
 <details className="wm-rules"><summary>Rapora giren hareketler ({summary.movements.length})</summary>
 <DataTable key={date+shift} label="Transfer ayrıntıları" columns={columns} rows={summary.movements}/></details>
 </>;
}
function DailyOutput({summary,date,shift}:{summary:ReturnType<typeof summarizeDaily>;date:string;shift:string}){
 const key='duzce-daily:'+date+':'+shift;
 const [saved,setSaved]=useState(()=>{try{return localStorage.getItem(key)??'';}catch{return '';}});
 const [notes,setNotes]=useState(()=>{try{return sessionStorage.getItem(key)??saved;}catch{return saved;}});
 const [undo,setUndo]=useState<{saved:string;notes:string}|null>(null);
 const [message,setMessage]=useState(''),[storageError,setStorageError]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null);
 const doc=useMemo(()=>dailyDocument(summary,date,shift,notes),[summary,date,shift,notes]);
 useEffect(()=>{
  if(canvas.current)drawDaily(canvas.current,doc);
 },[doc]);
 function edit(value:string){
  setNotes(value);setMessage('');setUndo(null);
  try{sessionStorage.setItem(key,value);setStorageError(false);}catch{setStorageError(true);}
 }
 function save(){
  try{
   localStorage.setItem(key,notes);
   sessionStorage.removeItem(key);
   setSaved(notes);setUndo(null);setStorageError(false);setMessage('Yapılan işler kaydedildi.');
  }catch{setStorageError(true);}
 }
 function reset(){
  try{
   sessionStorage.removeItem(key);
   localStorage.removeItem(key);
   setUndo({saved,notes});setNotes('');setSaved('');setStorageError(false);setMessage('İş listesi sıfırlandı.');
  }catch{setStorageError(true);}
 }
 function restore(){
  if(!undo)return;
  try{
   localStorage.setItem(key,undo.saved);sessionStorage.setItem(key,undo.notes);
   setSaved(undo.saved);setNotes(undo.notes);setUndo(null);setStorageError(false);setMessage('İş listesi geri alındı.');
  }catch{setStorageError(true);}
 }
 function download(){
  canvas.current?.toBlob(blob=>{
   if(!blob){setMessage('Görsel oluşturulamadı. Yazdır seçeneğini kullanın.');return;}
   const link=document.createElement('a');
   link.download='duzce-nakil-'+date+(shift?'-'+shift.slice(0,2):'')+'.png';
   link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  },'image/png');
 }
 async function copy(){
  try{await navigator.clipboard.writeText(doc.text);setMessage('Rapor metni kopyalandı.');}
  catch{setMessage('Panoya erişilemedi. Görseli indirebilirsiniz.');}
 }
 return <div className="daily-layout">
  <section className="wm-card daily-editor">
   <label>Yapılan işler<textarea rows={9} maxLength={2000} value={notes} onChange={e=>edit(e.target.value)} placeholder={'Her satıra bir iş yazın.\nÖrnek: UR raflarındaki ürünler kardeş adreslere taşındı.'}/></label>
   <div className="daily-actions">
    <button className="wm-primary" onClick={save} disabled={!notes.trim()}><Save size={16}/>Kaydet</button>
    <button className="wm-secondary" onClick={reset} disabled={!notes&&!saved}><RotateCcw size={16}/>Sıfırla</button>
    {undo&&<button className="wm-secondary" onClick={restore}>Geri al</button>}
   </div>
   <p>{storageError?'Tarayıcı depolamasına erişilemedi.':notes!==saved?'Kaydedilmemiş değişiklikler var.':'İş listesi bu cihazda seçili tarih ve vardiyaya özeldir.'}</p>
   {!summary.movements.length&&<p role="status">Bu aralıkta eşleşen transfer yok.</p>}
   <div className="daily-actions">
    <button className="wm-primary" onClick={download}><Download size={16}/>Görseli indir</button>
    <button className="wm-secondary" onClick={copy}><Copy size={16}/>Metni kopyala</button>
    <button className="wm-secondary" onClick={()=>window.print()}><Printer size={16}/>Yazdır / PDF</button>
   </div>
   {message&&<p role="status">{message}</p>}
  </section>
  <div className="daily-preview"><canvas ref={canvas} aria-label={doc.text} role="img"/></div>
  <section className="daily-print"><header>hepsiburada　|　Düzce Depo</header><h1>{doc.heading}</h1><p>{doc.subtitle}</p>
   <h2>Transfer özeti</h2>{doc.lines.map(l=><p key={l.label}>{l.label} <b>{l.value}</b></p>)}<strong>{doc.total}</strong>
   {!!doc.tasks.length&&<><h2>Yapılan işler</h2><ul>{doc.tasks.map((t,i)=><li key={i}>{t}</li>)}</ul></>}
  </section>
 </div>;
}
