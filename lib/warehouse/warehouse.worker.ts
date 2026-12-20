import {matchAlt,parseAlt} from './alt-sum';
import { parseAddressPlan } from './address-plan';
import { readTransfers } from './transfers';
import { parseDT } from './dt';
import { analyze } from './analysis';
import { exportReport, exportWorkbook, parseAddresses, parseStock, readWorkbook, workbookMatrix } from './files';
import { detectReport } from './report-detection';
import {snapshot} from './nakil';
import {DEFAULT_SETTINGS} from './types';
import type { Address, Settings, StockRow } from './types';
import type { WorkBook } from 'xlsx';
let book:WorkBook|null=null;
let rows:StockRow[]=[];
self.onmessage=(event:MessageEvent)=>{
  const {id,action,payload}=event.data;
  try {
    let result:unknown;
    if(action==='detect') result=detectReport(payload.buffer,payload.name,stock=>{rows=stock;});
    else if(action==='snapshot'){
      if(!rows.length)throw Error('ZLX satırları bulunamadı.');
      result=snapshot(analyze(rows,[],DEFAULT_SETTINGS),payload.plan,payload.loaded);
      rows=[];
    }
    else if(action==='alt')result=matchAlt(parseAlt(workbookMatrix(readWorkbook(payload.buffer,payload.name),payload.sheet)),rows);
    else if(action==='open') {book=readWorkbook(payload.buffer,payload.name);result=book.SheetNames;}
    else if(action==='stock') {if(!book)throw new Error('Önce dosya seçin.');const next=parseStock(workbookMatrix(book,payload.sheet));rows=next;book=null;result=analyze(rows,payload.addresses as Address[],payload.settings as Settings);}
    else if(action==='transfers') {if(!book)throw new Error('Önce dosya seçin.');result=readTransfers(workbookMatrix(book,payload.sheet),book,payload.sheet);book=null;}
    else if(action==='dt') {if(!book)throw new Error('Önce dosya seçin.');result=parseDT(workbookMatrix(book,payload.sheet),!!book.Workbook?.WBProps?.date1904);book=null;}
    else if(action==='address-plan') {if(!book)throw new Error('Önce dosya seçin.');result=parseAddressPlan(workbookMatrix(book,payload.sheet),payload.warehouse);book=null;}
    else if(action==='addresses') {if(!book)throw new Error('Önce dosya seçin.');result=parseAddresses(workbookMatrix(book,payload.sheet));book=null;}
    else if(action==='analyze') result=analyze(rows,payload.addresses,payload.settings);
    else if(action==='export-report'){const buffer=exportReport(payload.sheets);self.postMessage({id,result:buffer},{transfer:[buffer]});return;}
    else if(action==='export') {const buffer=exportWorkbook(payload.rows);self.postMessage({id,result:buffer},{transfer:[buffer]});return;}
    else if(action==='clear') {book=null;rows=[];result=null;}
    else throw new Error('İşlem desteklenmiyor.');
    self.postMessage({id,result});
  } catch(error) {self.postMessage({id,error:error instanceof Error?error.message:'Dosya işlenemedi.'});}
};
