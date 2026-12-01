'use client';
import Link from 'next/link';
import TransferPanel from './TransferPanel';
import DTPanel from './DTPanel';
import AddressAvailability from './AddressAvailability';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, rackOf, type Analysis } from '../../lib/warehouse/types';
import { transferColumns, staffRows, matchesAddressGroup } from '../../lib/warehouse/consolidation';
import DataTable, { type Column } from './DataTable';
const columns:Column[]=[...transferColumns,{key:'sourceFloor',label:'Kaynak kat'},{key:'targetFloor',label:'Hedef kat'},{key:'warehouse',label:'Depo'},{key:'merchant',label:'Satıcı'}];
export default function WarehouseClient(){
 const [tab,setTab]=useState<'plans'|'addresses'|'dt'|'transfers'>('plans');
 const [visited,setVisited]=useState({addresses:false,dt:false,transfers:false});
 function selectTab(next:typeof tab){setTab(next);if(next!=='plans')setVisited(v=>({...v,[next]:true}));}
 const [analysis,setAnalysis]=useState<Analysis|null>(null);
 const [busy,setBusy]=useState('');const [error,setError]=useState('');const [filename,setFilename]=useState('');
 const [sheets,setSheets]=useState<string[]>([]);const [sheet,setSheet]=useState('');
 const [search,setSearch]=useState('');const [warehouse,setWarehouse]=useState('');const [merchant,setMerchant]=useState('');const [floor,setFloor]=useState('');const [addressGroup,setAddressGroup]=useState('');
 const worker=useRef<Worker|null>(null);const serial=useRef(0);
 const callbacks=useRef(new Map<number,{resolve:(v:unknown)=>void;reject:(e:Error)=>void}>());
 useEffect(()=>{const w=new Worker(new URL('../../lib/warehouse/warehouse.worker.ts',import.meta.url),{type:'module'});worker.current=w;const pending=callbacks.current;
 w.onmessage=e=>{const task=pending.get(e.data.id);if(task){pending.delete(e.data.id);if(e.data.error)task.reject(new Error(e.data.error));else task.resolve(e.data.result);}};
 w.onerror=()=>{for(const task of pending.values())task.reject(new Error('Analiz motoru durdu. Sayfayı yeniden açın.'));pending.clear();};
 return()=>{w.terminate();worker.current=null;for(const task of pending.values())task.reject(new Error('İşlem kapatıldı.'));pending.clear();};},[]);
 const request=useCallback(<T,>(action:string,payload:unknown,transfer:Transferable[]=[]):Promise<T>=>new Promise((resolve,reject)=>{if(!worker.current)return reject(new Error('Analiz motoru hazır değil.'));const id=++serial.current;callbacks.current.set(id,{resolve:v=>resolve(v as T),reject});worker.current.postMessage({id,action,payload},transfer);}),[]);
 async function analyzeSheet(selected:string){const result=await request<Analysis>('stock',{sheet:selected,addresses:[],settings:DEFAULT_SETTINGS});setAnalysis(result);setSheets([]);setSearch('');setWarehouse('');setMerchant('');setFloor('');setAddressGroup('');}
 async function upload(file:File){setBusy('Rapor analiz ediliyor…');setError('');setAnalysis(null);setSheets([]);setFilename(file.name);
 try{if(file.size>100*1024*1024)throw new Error('En fazla 100 MB dosya seçebilirsiniz.');const buffer=await file.arrayBuffer();const names=await request<string[]>('open',{buffer,name:file.name},[buffer]);if(names.length===1)await analyzeSheet(names[0]);else{setSheets(names);setSheet(names[0]??'');}}
 catch(e){setError(e instanceof Error?e.message:'Dosya okunamadı.');}finally{setBusy('');}}
 async function chooseSheet(){setBusy('Rapor analiz ediliyor…');setError('');try{await analyzeSheet(sheet);}catch(e){setError(e instanceof Error?e.message:'Analiz başarısız.');}finally{setBusy('');}}
 const plans=useMemo(()=>{const q=search.trim().toLocaleLowerCase('tr-TR');return (analysis?.plans??[]).filter(p=>(!warehouse||p.warehouse===warehouse)&&(!merchant||p.merchant===merchant)&&(!floor||p.sourceFloor===floor||p.targetFloor===floor)&&matchesAddressGroup(p,addressGroup)&&(!q||[p.source,p.target,p.sku,p.name].some(v=>v.toLocaleLowerCase('tr-TR').includes(q))));},[analysis,search,warehouse,merchant,floor,addressGroup]);
 const groupOptions=useMemo(()=>[...new Set((analysis?.positions??[]).filter(p=>p.quantity>0&&(!warehouse||p.warehouse===warehouse)&&(!merchant||p.merchant===merchant)&&(!floor||p.floor===floor)).map(p=>rackOf(p.address)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr',{numeric:true})),[analysis,warehouse,merchant,floor]);
 const groupStock=useMemo(()=>{const positions=(analysis?.positions??[]).filter(p=>p.quantity>0&&(!warehouse||p.warehouse===warehouse)&&(!merchant||p.merchant===merchant)&&(!floor||p.floor===floor)&&rackOf(p.address)===addressGroup);return {addresses:new Set(positions.map(p=>p.key)).size,quantity:positions.reduce((n,p)=>n+p.quantity,0)};},[analysis,warehouse,merchant,floor,addressGroup]);
 const owners=useMemo(()=>new Set(plans.map(p=>JSON.stringify([p.warehouse,p.merchant]))).size,[plans]);
 async function download(){if(!plans.length)return;setBusy('Excel hazırlanıyor…');setError('');try{
 const rows=staffRows(plans);
 const buffer=await request<ArrayBuffer>('export',{rows});const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=document.createElement('a');a.href=url;a.download='stok-birlestirme.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(e){setError(e instanceof Error?e.message:'Excel oluşturulamadı.');}finally{setBusy('');}}
 return <div className="wm wm-consolidation"><main className="wm-main"><header className="wm-header"><Link href="/">CleanGuy Tech</Link><button onClick={async()=>{const r=await fetch('/api/warehouse/session',{method:'DELETE'});if(r.ok)location.reload();else setError('Oturum kapatılamadı.');}}>Çıkış yap</button></header><div className="wm-content">
 <nav className="wm-tabs" aria-label="Depo görünümleri"><button aria-pressed={tab==='plans'} onClick={()=>selectTab('plans')}>Birleştirme önerileri</button><button aria-pressed={tab==='addresses'} onClick={()=>selectTab('addresses')}>Boş adresler</button><button aria-pressed={tab==='dt'} onClick={()=>selectTab('dt')}>DT takip</button><button aria-pressed={tab==='transfers'} onClick={()=>selectTab('transfers')}>Transfer hareketleri</button></nav><h1>{tab==='plans'?'Birleştirme önerileri':tab==='dt'?'DT takip':tab==='transfers'?'Transfer hareketleri':'Boş adresler'}</h1>{tab==='plans'&&<p>Aynı SKU ve satıcıya ait az stoklu adresleri çok stoklu adreslerde birleştirin. KAT0 ve Zemin arasında nakil yapılabilir.</p>}
 <section className="wm-card"><h2>ZLX stok raporu</h2><label>Dosya seç<input aria-label="Dosya seç" type="file" accept=".xlsx,.xls,.csv" disabled={!!busy} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file);e.target.value='';}}/></label><p>{filename||'Rapor yalnızca tarayıcınızda işlenir; sunucuya gönderilmez.'}</p>{sheets.length>0&&<div><select aria-label="Çalışma sayfası" value={sheet} onChange={e=>setSheet(e.target.value)}>{sheets.map(s=><option key={s}>{s}</option>)}</select><button disabled={!!busy} onClick={()=>void chooseSheet()}>Analiz et</button></div>}</section>
 {busy&&<p role="status">{busy}</p>}{error&&<p role="alert" className="wm-error">{error}</p>}
 <div hidden={tab!=='transfers'}>{visited.transfers&&<TransferPanel/>}</div>
 <div hidden={tab!=='dt'}>{visited.dt&&<DTPanel analysis={analysis} active={tab==='dt'}/>}</div>
 <div hidden={tab!=='addresses'}>{visited.addresses&&<AddressAvailability key={filename+String(analysis?.rowCount??0)} analysis={analysis}/>}</div>
 {tab==='plans'&&analysis&&<><div className="wm-summary"><span>{analysis.rowCount.toLocaleString('tr-TR')} rapor satırı</span><span>{plans.length.toLocaleString('tr-TR')} nakil önerisi</span><span>{plans.reduce((n,p)=>n+p.moved,0).toLocaleString('tr-TR')} taşınacak adet</span><span>{plans.reduce((n,p)=>n+p.freed,0).toLocaleString('tr-TR')} boşalabilecek adres</span></div>
 <div className="wm-filters"><label>Adres / SKU / ürün<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Ara…"/></label><label>Depo<select value={warehouse} onChange={e=>{setWarehouse(e.target.value);setAddressGroup('');}}><option value="">Tüm depolar</option>{[...new Set(analysis.plans.map(p=>p.warehouse))].map(v=><option key={v}>{v}</option>)}</select></label><label>Satıcı<select value={merchant} onChange={e=>{setMerchant(e.target.value);setAddressGroup('');}}><option value="">Tüm satıcılar</option>{[...new Set(analysis.plans.map(p=>p.merchant))].map(v=><option key={v}>{v}</option>)}</select></label><label>Kat (kaynak veya hedef)<select value={floor} onChange={e=>{setFloor(e.target.value);setAddressGroup('');}}><option value="">Tüm katlar</option><option>KAT0</option><option>Zemin</option></select></label><label>Adres grubu (kaynak veya hedef)<select value={addressGroup} onChange={e=>setAddressGroup(e.target.value)}><option value="">Tüm adres grupları</option>{groupOptions.map(g=><option key={g}>{g}</option>)}</select></label></div>
 {addressGroup&&<p>{addressGroup}: raporda {groupStock.addresses.toLocaleString('tr-TR')} dolu adres, {groupStock.quantity.toLocaleString('tr-TR')} adet stok. Listede yalnızca birleştirmeye uygun nakiller gösterilir; stok bulunması tek başına nakil önerisi oluşturmaz.</p>}
 <p>Rezerve stok bulunan kaynak adresler ve operasyon alanları hariçtir. Hedef adresin fiziksel kapasitesini nakil öncesinde kontrol edin. Rapor anlıktır; yeni işlem öncesinde güncel rapor yükleyin.</p>
 {analysis.warnings.filter(w=>!w.startsWith('Boş adres')).map(w=><p key={w} role="status">{w}</p>)}
 <button className="wm-primary" disabled={!!busy||!plans.length||owners>1} onClick={()=>void download()}>Personel Excel’ini indir ({plans.length})</button>
 {owners>1&&<p>Personel çıktısı için tek depo ve satıcı seçin.</p>}
 <p>Excel sütunları: Kaynak adres · Ürün adedi · Hedef adres · Hedefteki ürün adedi · SKU · Ürün. Seçtiğiniz filtrelerdeki tüm öneriler aktarılır.</p>
 <p>Hedefteki ürün adedi, aynı SKU’nun rapordaki stok miktarıdır; diğer önerilerin henüz yapılmamış nakilleri bu sayıya eklenmez. Tablo sayfa başına 50 öneri gösterir.</p>
 <DataTable key={`${search}|${warehouse}|${merchant}|${floor}|${addressGroup}`} rows={plans} columns={columns} searchable={false} label="Nakil listesi"/>
 </>}
 </div></main></div>;
}
