import {parseAlt} from './alt-sum';
import { normalize,type StockRow } from './types';
import {readWorkbook,workbookMatrix,parseStock} from './files';
import {parseDT} from './dt';
import {readTransfers} from './transfers';
import type {ReportKind} from './storage';
function hasDT(matrix:unknown[][]){
 const h=matrix.slice(0,30).findIndex(r=>r.some(v=>normalize(v)==='bpc')&&r.some(v=>normalize(v)==='hbsku'));
 if(h<0)return false;
 const col=matrix[h].findIndex(v=>normalize(v)==='bpc');
 return matrix.some(r=>/^DT(00|OPS|ARZ)/i.test(String(r[col]??'').trim()));
}
export function detectReport(buffer:ArrayBuffer,name:string,onStock?:(rows:StockRow[])=>void):{kind:ReportKind;sheet:string;skipped?:number}{
 const book=readWorkbook(buffer,name);const matches:Array<{kind:ReportKind;sheet:string;skipped?:number}>=[];
 for(const sheet of book.SheetNames){const matrix=workbookMatrix(book,sheet);const has=(fields:string[])=>matrix.slice(0,30).some(r=>fields.every(f=>r.some(v=>normalize(v)===f)));
 if(has(['depokod','malzemesku','rezervemiktar'])){const stock=parseStock(matrix);onStock?.(stock);matches.push({kind:'stock',sheet});}
 else if(has(['lokasyon','hbsku','stoktipi','stok'])&&!hasDT(matrix)){parseAlt(matrix);matches.push({kind:'alt',sheet});}
 else if(has(['bpc','hbsku','stoktipi'])){parseDT(matrix,!!book.Workbook?.WBProps?.date1904);matches.push({kind:'dt',sheet});}
 else if(has(['productsku','kaynakadressepet','hedefadressepet'])){const {issues}=readTransfers(matrix,book,sheet);matches.push({kind:'transfers',sheet,...(issues.length?{skipped:issues.length}:{})});}
 }
 if(matches.length!==1)throw Error(matches.length?'Dosyada birden fazla rapor var; yalnız ilgili sayfayı içeren dosya yükleyin.':'ZLX, Alt-Kat-Sum, DT veya transfer raporu tanınamadı.');return matches[0];
}
