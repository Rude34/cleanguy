import * as XLSX from 'xlsx';
import {normalize} from './types';
import {numberValue,type Matrix} from './files';
export type Transfer={id:string;merchant:string;depot:string;date:string;time:string;product:string;sku:string;source:string;target:string;quantity:number;employee:string};
const fields={merchant:'Merchant',depot:'Depo_Adi',date:'IslemTarihi',time:'Saat',product:'name',sku:'ProductSku',source:'kaynak_adres_sepet',target:'hedef_adres_sepet',quantity:'Miktar',employee:'Kullanici'};
export type TransferImport={
 rows:Transfer[];
 issues:string[];
 dateNotice:string;
};
const pad=(n:number)=>String(n).padStart(2,'0');
function calendarDate(y:number,m:number,d:number){
 const leap=y%4===0&&(y%100!==0||y%400===0);
 const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 if(y<1||y>9999||m<1||m>12||d<1||d>days[m-1])return '';
 return String(y).padStart(4,'0')+'-'+pad(m)+'-'+pad(d);
}
const slash=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
function slashDates(match:RegExpMatchArray){
 const [,a,b,y]=match.map(Number);
 return {mdy:calendarDate(y,a,b),dmy:calendarDate(y,b,a)};
}
function transferDate(raw:unknown,dayFirst:boolean,date1904:boolean){
 const value=String(raw??'').trim();
 if(typeof raw==='number'||/^\d{5}(?:\.\d+)?$/.test(value)){
  const serial=Math.floor(Number(raw));
  if(!Number.isFinite(serial)||serial<0||(!date1904&&(serial===0||serial===60)))return '';
  const parsed=XLSX.SSF.parse_date_code(serial,{date1904});
  return parsed?calendarDate(parsed.y,parsed.m,parsed.d):'';
 }
 const iso=value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(iso)return calendarDate(+iso[1],+iso[2],+iso[3]);
 const dot=value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
 if(dot)return calendarDate(+dot[3],+dot[2],+dot[1]);
 const match=value.match(slash);
 if(!match)return '';
 const {mdy,dmy}=slashDates(match);
 return dayFirst?dmy||mdy:mdy||dmy;
}
function transferTime(raw:unknown){
 if(typeof raw==='number'&&raw>=0&&raw<1){
  const minutes=Math.floor(raw*1440+1e-7);
  return pad(Math.floor(minutes/60))+':'+pad(minutes%60);
 }
 const match=String(raw??'').trim().match(/^(\d{1,2}):([0-5]\d)(:[0-5]\d)?$/);
 return match&&+match[1]<24?pad(+match[1])+':'+match[2]+(match[3]??''):'';
}
export function readTransfers(matrix:Matrix,book?:XLSX.WorkBook,sheet?:string):TransferImport{
 const index=matrix.slice(0,30).findIndex(r=>Object.values(fields).every(c=>r.some(v=>normalize(v)===normalize(c))));
 if(index<0)throw Error('Transfer raporu başlıkları bulunamadı.');
 const headers=matrix[index].map(normalize);
 const columns=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,headers.indexOf(normalize(v))]));
 const ws=book&&sheet?book.Sheets[sheet]:undefined;
 const start=XLSX.utils.decode_range(ws?.['!ref']??'A1').s;
 const date1904=!!book?.Workbook?.WBProps?.date1904;
 // Formatted Excel dates can display two-digit years. Read only transfer dates and times from the original cells.
 const raw=(i:number,key:'date'|'time')=>ws?.[XLSX.utils.encode_cell({r:start.r+i,c:start.c+columns[key]})]?.v??matrix[i][columns[key]];
 let us=false,eu=false,ambiguous=false;
 const dates:unknown[]=[];
 for(let i=index+1;i<matrix.length;i++){
  const value=dates[i]=raw(i,'date');
  if(typeof value!=='string')continue;
  const match=value.trim().match(slash);
  if(!match)continue;
  const {mdy,dmy}=slashDates(match);
  if(mdy&&dmy)ambiguous ||= mdy!==dmy;
  else if(mdy)us=true;
  else if(dmy)eu=true;
 }
 const dayFirst=eu&&!us;
 const dateNotice=ambiguous?'İki şekilde okunabilen tarihler '+(dayFirst?'DD/MM/YYYY (gün/ay/yıl)':'MM/DD/YYYY (ay/gün/yıl)')+' olarak yorumlandı.':'';
 const rows:Transfer[]=[],issues:string[]=[];
 for(let i=index+1;i<matrix.length;i++){
  const r=matrix[i];
  if(!r.some(v=>String(v??'').trim()))continue;
  const label='Satır '+(start.r+i+1);
  const date=transferDate(dates[i],dayFirst,date1904);
  const rawTime=raw(i,'time');
  const time=transferTime(rawTime);
  if(!date||!time){
   const value=!date?dates[i]:rawTime;
   issues.push(label+': geçersiz '+(!date?'işlem tarihi':'saat')+' — '+JSON.stringify(value??''));
   continue;
  }
  const get=(key:string)=>String(r[columns[key]]??'').trim();
  const missing=(['depot','sku','source','target'] as const).find(k=>!get(k));
  if(missing){issues.push(label+': '+fields[missing]+' eksik.');continue;}
  let quantity:number;
  try{quantity=numberValue(r[columns.quantity],label);}
  catch(error){if(!(error instanceof Error))throw error;issues.push(error.message);continue;}
  rows.push({id:'transfer-'+(i-index-1),date,time,quantity,merchant:get('merchant'),depot:get('depot'),
   product:get('product'),sku:get('sku'),source:get('source'),target:get('target'),employee:get('employee')||'Kullanıcı belirtilmemiş'});
 }
 if(!rows.length)throw Error(issues.length?'Geçerli transfer yok. '+issues.length+' satır atlandı. '+issues.slice(0,5).join(' '):'Transfer raporu boş.');
 return {rows,issues,dateNotice};
}
export function parseTransfers(matrix:Matrix){return readTransfers(matrix).rows;}
export function employeeSummary(rows:Transfer[]){
 const map=new Map<string,{employee:string;lines:number;quantity:number;skus:Set<string>;days:Set<string>;routes:Set<string>}>();
 for(const r of rows){let item=map.get(r.employee);if(!item){item={employee:r.employee,lines:0,quantity:0,skus:new Set(),days:new Set(),routes:new Set()};map.set(r.employee,item);}item.lines++;item.quantity+=r.quantity;item.skus.add(r.sku);item.days.add(r.date);item.routes.add(JSON.stringify([r.depot,r.source,r.target]));}
 return [...map.values()].map(p=>({employee:p.employee,lines:p.lines,quantity:p.quantity,skuCount:p.skus.size,dayCount:p.days.size,routeCount:p.routes.size})).sort((a,b)=>b.quantity-a.quantity||a.employee.localeCompare(b.employee,'tr'));
}
