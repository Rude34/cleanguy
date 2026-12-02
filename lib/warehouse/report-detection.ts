import { normalize } from './types';
import {readWorkbook,workbookMatrix,parseStock} from './files';
import {parseDT} from './dt';
import {parseTransfers} from './transfers';
import type {ReportKind} from './storage';
export function detectReport(buffer:ArrayBuffer,name:string):{kind:ReportKind;sheet:string}{
 const book=readWorkbook(buffer,name);const matches:Array<{kind:ReportKind;sheet:string}>=[];
 for(const sheet of book.SheetNames){const matrix=workbookMatrix(book,sheet);const has=(fields:string[])=>matrix.slice(0,30).some(r=>fields.every(f=>r.some(v=>normalize(v)===f)));
 if(has(['depokod','malzemesku','rezervemiktar'])){parseStock(matrix);matches.push({kind:'stock',sheet});}
 else if(has(['bpc','hbsku','stoktipi'])){parseDT(matrix,!!book.Workbook?.WBProps?.date1904);matches.push({kind:'dt',sheet});}
 else if(has(['productsku','kaynakadressepet','hedefadressepet'])){parseTransfers(matrix);matches.push({kind:'transfers',sheet});}
 }
 if(matches.length!==1)throw Error(matches.length?'Dosyada birden fazla rapor var; yalnız ilgili sayfayı içeren dosya yükleyin.':'ZLX, DT veya transfer raporu tanınamadı.');return matches[0];
}
