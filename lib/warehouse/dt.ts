import * as XLSX from 'xlsx';
import { normalize, type Analysis } from './types';
import { numberValue, type Matrix } from './files';
export type DTItem={id:string;dt:string;kind:string;sku:string;name:string;firm:string;depot:string;quantity:number;date:string;status:string};
export function parseDT(matrix:Matrix,date1904=false):DTItem[]{
 const required=['BPC','HB SKU','Stok','Tarih','Firma','Depo','Stok Tipi'];const h=matrix.findIndex(r=>required.every(c=>r.some(v=>normalize(v)===normalize(c))));if(h<0)throw Error('DT raporu sütunları bulunamadı.');const headers=matrix[h].map(normalize);const result:DTItem[]=[];
 for(const [i,r] of matrix.slice(h+1).entries()){const get=(c:string)=>r[headers.indexOf(normalize(c))];const str=(c:string)=>String(get(c)??'').trim();const dt=str('BPC').toUpperCase();const kind=dt.startsWith('DT00')?'Mal kabul':dt.startsWith('DTARZ')?'İade':dt.startsWith('DTOPS')?'İptal / Alt-Kat-Sum':'';if(!kind||normalize(str('Stok Tipi'))!=='fizikselstok')continue;
 const quantity=numberValue(get('Stok'),`Satır ${h+i+2}`);if(!quantity)continue;const sku=str('HB SKU');if(!sku)throw Error(`Satır ${h+i+2}: SKU eksik.`);
 let date='';const raw=get('Tarih');if(typeof raw==='number'){const d=XLSX.SSF.parse_date_code(raw,{date1904});if(d)date=`${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`;}else{const t=String(raw??'').trim();const m=t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);if(m){
 const monthFirst=t.includes('/')&&Number(m[2])>12;
 const month=m[monthFirst?1:2],day=m[monthFirst?2:1];
 date=[m[3],month.padStart(2,'0'),day.padStart(2,'0')].join('-');
 }else if(/^\d{4}-\d{2}-\d{2}/.test(t))date=t.slice(0,10);}
 if(date){const d=new Date(date+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date)date='';}
 result.push({id:`dt-${i}`,dt,kind,sku,name:str('Açıklama'),firm:str('Firma'),depot:str('Depo'),quantity,date,status:str('Durum')});
 }return result;
}
export function dtDeadline(date:string,hour:number){if(!date)return null;const n=Date.parse(`${date}T${String(hour).padStart(2,'0')}:00:00+03:00`);return Number.isFinite(n)?n+86400000:null;}
export function dtRemaining(deadline:number|null,now:number){if(deadline===null)return 'Tarih eksik';const min=Math.ceil(Math.abs(deadline-now)/60000);return `${deadline<=now?'Gecikti: ':'Kalan: '}${Math.floor(min/60)} sa ${min%60} dk`;}
export function siblingAddresses(analysis:Analysis,sku:string,warehouse='',merchant=''){return analysis.positions.filter(p=>p.sku===sku&&(!warehouse||p.warehouse===warehouse)&&(!merchant||p.merchant===merchant)&&p.quantity>0&&p.active&&normalize(p.area)==='satilabilirdepoalani'&&!/^(DT|BPC|SHOPPER)/i.test(p.address)&&!/bpc|shopper|^dt$/.test(normalize(p.type))).sort((a,b)=>b.quantity-a.quantity);}
