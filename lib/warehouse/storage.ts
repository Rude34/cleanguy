import type { Address } from './types';
async function database():Promise<IDBDatabase> {return new Promise((resolve,reject)=>{const r=indexedDB.open('cleanguy-warehouse',1);r.onupgradeneeded=()=>r.result.createObjectStore('config');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('Tarayıcı depolaması açılamadı.'));});}
export async function loadAddresses():Promise<Address[]> {const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('config','readonly');const r=tx.objectStore('config').get('addresses');r.onsuccess=()=>resolve(r.result??[]);r.onerror=()=>reject(new Error('Adresler okunamadı.'));tx.oncomplete=()=>db.close();});}
export async function saveAddresses(addresses:Address[]):Promise<void> {const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('config','readwrite');tx.objectStore('config').put(addresses,'addresses');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(new Error('Adres listesi kaydedilemedi. Tarayıcı depolama alanı dolu olabilir.'));};});}
export type ReportKind='stock'|'alt'|'dt'|'transfers';
export type SavedReport={kind:ReportKind;skipped?:number;file:File;sheet:string;savedAt:string};
export async function loadReports():Promise<SavedReport[]>{const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('config','readonly');const r=tx.objectStore('config').get('reports');r.onsuccess=()=>resolve(r.result??[]);r.onerror=()=>reject(Error('Kayıtlı raporlar okunamadı.'));tx.oncomplete=()=>db.close();});}
export function mergeReports(existing:SavedReport[],incoming:SavedReport[]):SavedReport[]{
 const kinds=new Set(incoming.map(r=>r.kind));
 if(kinds.size!==incoming.length)throw Error('Aynı türde iki rapor seçildi. Her tür için yalnızca bir dosya seçin.');
 return [...existing.filter(r=>!kinds.has(r.kind)),...incoming];
}
export async function saveReports(reports:SavedReport[]):Promise<void>{mergeReports([],reports);const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('config','readwrite');const store=tx.objectStore('config');const r=store.get('reports');r.onsuccess=()=>store.put(mergeReports(r.result??[],reports),'reports');tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(Error('Dosya kaydedilemedi. Tarayıcı depolama alanı dolu olabilir; önceki rapor korundu.'));};});}
