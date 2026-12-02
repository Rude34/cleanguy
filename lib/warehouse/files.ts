import * as XLSX from 'xlsx';
import { STOCK_COLUMNS, normalize, rackOf, addressKey, type Address, type StockRow } from './types';
export type Matrix = unknown[][];
export function numberValue(value: unknown, label: string): number {
  let text=String(value??'').trim();
  if(!text) throw new Error(`${label}: miktar boş olamaz.`);
  if(typeof value==='number') { if(!Number.isFinite(value)||value<0) throw new Error(`${label}: negatif veya geçersiz miktar.`); return value; }
  text=text.replace(/\s/g,'');
  if(/^\d{1,3}[.,]\d{3}$/.test(text)) throw new Error(`${label}: ondalık/binlik ayracı belirsiz. Binlik ayracını kaldırın veya sayıyı Excel sayısal hücresi olarak kaydedin.`);
  if(text.includes(',')) text=text.replace(/\./g,'').replace(',','.');
  if(!/^\d+(?:\.\d+)?$/.test(text)) throw new Error(`${label}: “${String(value).slice(0,35)}” geçerli bir miktar değil.`);
  const n=Number(text);if(!Number.isFinite(n)||n<0) throw new Error(`${label}: geçersiz miktar.`);return n;
}
export function table(matrix:Matrix, required:string[]) {
  const rowIndex=matrix.slice(0,30).findIndex(row=>required.every(c=>row.some(v=>normalize(v)===normalize(c)||(c==='Mechant'&&normalize(v)==='merchant'))));
  if(rowIndex<0) throw new Error(`İlk 30 satırda gerekli sütunlar bulunamadı: ${required.join(', ')}. Doğru çalışma sayfasını seçin.`);
  const headers=matrix[rowIndex].map(normalize).map(h=>h==='merchant'?'mechant':h);
  if(new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length) throw new Error('Tekrarlanan sütun başlıkları var. Her sütun bir kez bulunmalı.');
  const index=Object.fromEntries(headers.map((h,i)=>[h,i]));
  return {rows:matrix.slice(rowIndex+1),rowIndex,get:(row:unknown[],name:string)=>row[index[normalize(name)]]};
}
export function parseStock(matrix:Matrix):StockRow[] {
  const t=table(matrix,[...STOCK_COLUMNS]);const rows:StockRow[]=[];
  for(let i=0;i<t.rows.length;i++) {
    const r=t.rows[i];if(!r.some(v=>String(v??'').trim())) continue;
    const label=`Satır ${t.rowIndex+i+2}`;
    const row=Object.fromEntries(STOCK_COLUMNS.map(c=>[c,String(t.get(r,c)??'').trim()])) as unknown as StockRow;
    for(const c of ['DepoKod','Adres','MalzemeSKU','Mechant'] as const) if(!row[c]) throw new Error(`${label}: ${c} boş olamaz.`);
    row.quantity=numberValue(t.get(r,'Miktar'),`${label} / Miktar`);
    row.reserved=numberValue(t.get(r,'RezerveMiktar'),`${label} / RezerveMiktar`);
    if(row.reserved>row.quantity) throw new Error(`${label}: rezerve miktar toplam miktardan büyük.`);
    rows.push(row);
  }
  if(!rows.length) throw new Error('Raporda stok satırı bulunamadı.');
  return rows;
}
export function parseAddresses(matrix:Matrix):Address[] {
  const t=table(matrix,['DepoKod','Adres']);const addresses=new Map<string,Address>();
  for(let i=0;i<t.rows.length;i++) {
    const row=t.rows[i];if(!row.some(v=>String(v??'').trim()))continue;
    const text=(name:string)=>String(t.get(row,name)??'').trim();
    const warehouse=text('DepoKod'),address=text('Adres');
    if(!warehouse||!address) throw new Error(`Satır ${t.rowIndex+i+2}: DepoKod ve Adres zorunlu.`);
    const active=normalize(text('Aktif')||'evet');
    if(!['evet','hayir','true','false','1','0','aktif','pasif'].includes(active)) throw new Error(`Satır ${t.rowIndex+i+2}: Aktif alanı Evet/Hayır olmalı.`);
    const capacity=text('Kapasite')?numberValue(t.get(row,'Kapasite'),`Satır ${t.rowIndex+i+2} / Kapasite`):undefined;
    const item:Address={warehouse,address,floor:text('Kat'),zone:text('Bolge'),rack:text('RafGrubu')||rackOf(address),type:text('AdresTipi'),active:['evet','true','1','aktif'].includes(active),capacity};
    const key=addressKey(warehouse,address);
    const prior=addresses.get(key);if(prior&&JSON.stringify(prior)!==JSON.stringify(item)) throw new Error(`${address}: adres listesinde çelişen tekrar var.`);
    addresses.set(key,item);
  }
  if(!addresses.size)throw new Error('Adres listesi boş.');
  return [...addresses.values()];
}
export function readWorkbook(data:ArrayBuffer,filename:string) {
  if(!/\.(xlsx|xls|csv)$/i.test(filename))throw new Error('Yalnızca XLSX, XLS veya CSV dosyası yükleyin.');
  if(data.byteLength>100*1024*1024)throw new Error('Dosya 100 MB sınırını aşıyor. Daha küçük raporlara bölün.');
  // CSV strings preserve leading zeros; numeric XLS cells use their displayed number format.
  return XLSX.read(data,{type:'array',raw:true,cellDates:false,cellFormula:false});
}
export function workbookMatrix(book:XLSX.WorkBook,sheet:string):Matrix {
  if(!book.Sheets[sheet])throw new Error('Çalışma sayfası bulunamadı.');
  const ws=book.Sheets[sheet];
  const range=XLSX.utils.decode_range(ws['!ref']??'A1');
  if(range.e.r>500000||range.e.c>255)throw new Error('Sayfa sınırı: en fazla 500.000 satır ve 256 sütun.');
  const matrix:Matrix=XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:'',blankrows:true});
  const numericColumns=new Set<number>();
  for(const row of matrix.slice(0,30)) row.forEach((v,c)=>{if(['miktar','rezervemiktar','kapasite','stok','tarih'].includes(normalize(v)))numericColumns.add(c);});
  for(let r=0;r<matrix.length;r++) for(const c of numericColumns) {
    const cell=ws[XLSX.utils.encode_cell({r:r+range.s.r,c:c+range.s.c})];
    if(cell?.t==='n')matrix[r][c]=cell.v;
  }
  return matrix;
}
export function exportWorkbook(rows:Record<string,unknown>[],sheet='Rapor'):ArrayBuffer {
  const book=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(rows);
  // Data is serialized as string cells, never as executable formulas.
  ws['!cols']=Object.keys(rows[0]??{}).map(()=>({wch:24}));
  XLSX.utils.book_append_sheet(book,ws,sheet);
  return XLSX.write(book,{type:'array',bookType:'xlsx'}) as ArrayBuffer;
}

export function exportReport(sheets:{name:string;rows:Record<string,unknown>[]}[]):ArrayBuffer{
 const book=XLSX.utils.book_new();
 for(const sheet of sheets){const ws=XLSX.utils.json_to_sheet(sheet.rows);ws['!cols']=Object.keys(sheet.rows[0]??{}).map(()=>({wch:24}));if(ws['!ref'])ws['!autofilter']={ref:ws['!ref']};XLSX.utils.book_append_sheet(book,ws,sheet.name);}
 return XLSX.write(book,{type:'array',bookType:'xlsx'}) as ArrayBuffer;
}
