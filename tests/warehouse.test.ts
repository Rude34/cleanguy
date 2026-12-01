import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { analyze } from '../lib/warehouse/analysis';
import { STOCK_COLUMNS, DEFAULT_SETTINGS, floorOf, rackOf, typeOf, type Address, type StockRow } from '../lib/warehouse/types';
import { parseStock, parseAddresses, readWorkbook, workbookMatrix, exportWorkbook } from '../lib/warehouse/files';
import { configured, issueSession, validSession, passwordMatches } from '../lib/warehouse/auth';
const row=(address:string,quantity:number,extra:Partial<StockRow>={}):StockRow=>({...Object.fromEntries(STOCK_COLUMNS.map(c=>[c,''])),Mechant:'M1',DepoKod:'D1',DepoAd:'Depo',Kat:'Kat0',Bolge:'Kat0',BolgeTipi:'Satılabilir Depo Alanı',AdresTipi:'Raf',Adres:address,MalzemeSKU:'00123',MalzemeAd:'Ürün',quantity,reserved:0,...extra} as StockRow);
const addr=(address:string,extra:Partial<Address>={}):Address=>({warehouse:'D1',address,floor:'Kat0',zone:'Kat0',rack:'UR1',type:'Raf',active:true,...extra});
const run=(rows:StockRow[],addresses:Address[]=[])=>analyze(rows,addresses,DEFAULT_SETTINGS);
test('duplicate rows aggregate by warehouse/address/SKU/merchant and transfers retain stock',()=>{const a=run([row('A',1),row('A',2),row('B',5),row('C',20)]);assert.equal(a.total,28);assert.equal(a.positions.find(p=>p.address==='A')?.quantity,3);assert.equal(a.plans.length,2);assert.equal(a.plans.reduce((n,p)=>n+p.moved,0),8);assert.equal(a.plans.at(-1)?.after,28);assert.equal(a.freed,2);assert.equal(a.empty,null);});
test('only active master addresses minus positive stock are empty; depots are distinct',()=>{const a=run([row('A',3),row('B',0)],[addr('A'),addr('B'),addr('C',{active:false}),addr('A',{warehouse:'D2'})]);assert.deepEqual(a.empty?.map(r=>[r.warehouse,r.address]),[['D1','B'],['D2','A']]);assert.equal(a.knownActive,3);assert.equal(a.occupiedKnown,1);});
test('reserved sources excluded, target reserved displayed; multi-SKU sources are not freed',()=>{const a=run([row('A',3),row('A',2,{MalzemeSKU:'OTHER'}),row('B',4,{reserved:1}),row('C',20,{reserved:7})]);assert.equal(a.plans.length,1);assert.equal(a.plans[0].source,'A');assert.equal(a.plans[0].reserved,7);assert.equal(a.freed,0);assert.equal(a.filled.find(p=>p.address==='A')?.skus,2);});
test('capacity uses total target occupancy, not just matching SKU; cumulative plans cannot overflow',()=>{const rows=[row('A',3),row('B',5),row('C',20),row('C',4,{MalzemeSKU:'OTHER'})];const a=run(rows,[addr('C',{capacity:28})]);assert.equal(a.plans.filter(p=>p.target==='C').reduce((n,p)=>n+p.moved,0),3);assert.ok(a.plans.every(p=>p.capacity.includes('Uygun')||p.capacity.includes('gerekli')));assert.match(run([row('A',3),row('C',20)]).plans[0].capacity,/gerekli/);});
test('different depots and merchants remain separate while zones can merge',()=>{const a=run([row('A',20),row('B',3,{DepoKod:'D2'}),row('C',3,{Mechant:'M2'}),row('D',3,{Bolge:'Üst Kat'}),row('BPC-1',2),row('DT01',2),row('Shopper-1',2),row('E',3,{BolgeTipi:'Hasarlı'})]);assert.equal(a.plans.length,1);assert.equal(a.plans[0].source,'D');});
test('no address is source and destination across conflicting SKU plans; sources used once',()=>{const a=run([row('A',3),row('B',20),row('A',20,{MalzemeSKU:'TWO'}),row('C',3,{MalzemeSKU:'TWO'})]);const sources=new Set(a.plans.map(p=>p.source));assert.equal(sources.size,a.plans.length);assert.ok(a.plans.every(p=>!sources.has(p.target)));assert.equal(a.freed,0);});
test('low source first across zones, reserved zero duplicate cannot hide reservation',()=>{const a=analyze([row('A',20),row('B',5),row('C',3),row('D',1,{Bolge:'Üst Kat'})],[],{...DEFAULT_SETTINGS,sameZone:false});assert.deepEqual(a.plans.map(p=>p.source),['D','C','B']);const b=run([row('A',20),row('B',2),row('B',1,{reserved:1})]);assert.equal(b.plans.length,0);});
test('editable prefix classification, inactive master and conflicting report metadata',()=>{const a=analyze([row('X1-01',3),row('X1-02',20)],[],{...DEFAULT_SETTINGS,rules:[{prefix:'X1-',type:'Palet',rack:'UR1'}]});assert.equal(a.positions[0].type,'Palet');assert.equal(run([row('A',3),row('B',20)],[addr('A',{active:false})]).plans.length,0);assert.equal(run([row('A',2),row('A',1,{BolgeTipi:'Hasarlı'}),row('B',20)]).plans.length,0);});
test('headers, missing values, reservations and locale numbers are validated',()=>{const data=STOCK_COLUMNS.map(c=>({ ...row('A',3),Miktar:'1.234,5',RezerveMiktar:'0'}[c]));const parsed=parseStock([[...STOCK_COLUMNS],data]);assert.equal(parsed[0].quantity,1234.5);assert.equal(parsed[0].MalzemeSKU,'00123');assert.throws(()=>parseStock([['Adres'],['A']]),/sütun/);assert.throws(()=>parseStock([[...STOCK_COLUMNS],data.map((v,i)=>i===14?'-1':v)]),/geçerli|negatif/);assert.throws(()=>parseStock([[...STOCK_COLUMNS],data.map((v,i)=>i===15?'9999':v)]),/rezerve/);assert.throws(()=>parseAddresses([['DepoKod','Adres','Kapasite'],['D1','A',4],['D1','A',5]]),/çelişen/);});
test('real XLSX/XLS/CSV round trips preserve zero-prefixed SKU and numeric cell values',()=>{for(const type of ['xlsx','xls','csv'] as const){const cells=[STOCK_COLUMNS as unknown as string[],STOCK_COLUMNS.map(c=>({...row('A',1234),Miktar:1234,RezerveMiktar:0}[c]))];const wb=XLSX.utils.book_new();const ws=XLSX.utils.aoa_to_sheet(cells);ws.O2.z=type==='csv'?'0':'#,##0';XLSX.utils.book_append_sheet(wb,ws,'ZLX');const buffer=XLSX.write(wb,{type:'array',bookType:type});const imported=parseStock(workbookMatrix(readWorkbook(buffer,`test.${type}`),'ZLX' in readWorkbook(buffer,`test.${type}`).Sheets?'ZLX':'Sheet1'));assert.equal(imported[0].MalzemeSKU,'00123');assert.equal(imported[0].quantity,1234);}const output=exportWorkbook([{SKU:'=1+1',Miktar:3}]);const out=readWorkbook(output,'out.xlsx');assert.equal(out.Sheets.Rapor.A2.t,'s');assert.equal(out.Sheets.Rapor.A2.f,undefined);});
test('100,000 rows parse and analyze without losing stock',()=>{const matrix:unknown[][]=[[...STOCK_COLUMNS]];for(let i=0;i<100000;i++){const r={...row(`UR${i%4+1}-${i%20000}`,1,{MalzemeSKU:`SKU-${i%10000}`}),Miktar:1,RezerveMiktar:0};matrix.push(STOCK_COLUMNS.map(c=>r[c]));}const begin=performance.now();const a=run(parseStock(matrix));assert.equal(a.rowCount,100000);assert.equal(a.total,100000);assert.equal(a.uniqueSku,10000);assert.equal(a.filled.length,20000);console.log(`100k parse + analysis: ${Math.round(performance.now()-begin)} ms`);});
test('session fails closed and rejects expired or tampered tokens',()=>{process.env.WAREHOUSE_ACCESS_PASSWORD='test-only-password';process.env.WAREHOUSE_SESSION_SECRET='test-only-secret-at-least-32-characters';assert.equal(configured(),true);assert.equal(passwordMatches('wrong'),false);assert.equal(passwordMatches('test-only-password'),true);const token=issueSession(1000);assert.equal(validSession(token,1001),true);assert.equal(validSession(token+'0',1001),false);assert.equal(validSession(token,1000+9*3600000),false);delete process.env.WAREHOUSE_SESSION_SECRET;assert.equal(validSession(token,1001),false);});
test('reserved stock in another SKU blocks the whole source address',()=>{const a=run([row('A',3),row('A',2,{MalzemeSKU:'OTHER',reserved:1}),row('B',20)]);assert.equal(a.plans.length,0);});
test('ambiguous CSV amount separators are rejected instead of silently changing stock',()=>{const r={...row('A',3),Miktar:'1,234',RezerveMiktar:'0'};assert.throws(()=>parseStock([[...STOCK_COLUMNS],STOCK_COLUMNS.map(c=>r[c])]),/belirsiz/);});
test('100,000-row XLSX file round trip and analysis',()=>{
 const data:unknown[][]=[[...STOCK_COLUMNS]];
 for(let i=0;i<100000;i++){const r={...row(`UR1-${i%10000}`,1,{MalzemeSKU:`SKU-${i%5000}`}),Miktar:1,RezerveMiktar:0};data.push(STOCK_COLUMNS.map(c=>r[c]));}
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(data),'ZLX');
 const buffer=XLSX.write(wb,{type:'array',bookType:'xlsx',compression:true});
 const began=performance.now();const a=run(parseStock(workbookMatrix(readWorkbook(buffer,'large.xlsx'),'ZLX')));
 assert.equal(a.rowCount,100000);assert.equal(a.total,100000);assert.equal(a.filled.length,10000);
 console.log(`100k XLSX decode + parse + analysis: ${Math.round(performance.now()-began)} ms, ${Math.round(buffer.byteLength/1024/1024)} MB`);
});

test('warehouse address rules override missing or wrong report floors',()=>{
 for(const a of ['0DZC1-01-08','0DZC2-02-01','0DZC3-11-34','0DZC4-16-32','0DZC-BLK-04','0F1-01-1-1','0G7-02-1-1','0H7-01-1-1'])assert.equal(floorOf(a),'KAT0');
 for(const a of ['UR1-01-1-1','0UR1-01-1-1','DZC-1-129','DZC-21-01'])assert.equal(floorOf(a),'Zemin');
 assert.equal(rackOf('0DZC-BLK-04'),'0DZC-BLK');assert.equal(rackOf('0H7-01-1-1'),'0H7');assert.equal(rackOf('DZC-21-01'),'DZC-21');assert.equal(typeOf('0DZC1-01-08','Raf'),'Palet adresi');
 const a=run([row('0F1-01-1-1',30,{Kat:'Zemin'}),row('UR1-01-1-1',200,{Kat:'KAT0',Bolge:'Üst Kat'})]);assert.equal(a.plans.length,1);assert.equal(a.plans[0].sourceFloor,'KAT0');assert.equal(a.plans[0].targetFloor,'Zemin');assert.equal(a.plans[0].moved,30);
});
test('equal stocks are not moved; capacity fallback never sends more stock into less',()=>{
 assert.equal(run([row('A',20),row('B',20)]).plans.length,0);
 const a=run([row('A',100),row('B',20),row('C',3)],[addr('A',{capacity:100})]);assert.equal(a.plans.length,1);assert.equal(a.plans[0].source,'C');assert.equal(a.plans[0].target,'B');
});
import { transferColumns, staffRows, matchesAddressGroup } from '../lib/warehouse/consolidation';
test('all ground DZC groups and UR participate; zero padded groups keep original addresses',()=>{
 const inputs:StockRow[]=[];
 for(let n=5;n<=21;n++){const sku=`GROUND-${n}`;inputs.push(row(`DZC-${String(n).padStart(2,'0')}-01`,2,{MalzemeSKU:sku}),row(`UR1-${n}-1-1`,20,{MalzemeSKU:sku}));}
 const a=run(inputs);assert.equal(a.plans.length,17);
 for(let n=5;n<=21;n++){const matches=a.plans.filter(p=>matchesAddressGroup(p,`DZC-${n}`));assert.equal(matches.length,1);assert.equal(matches[0].source,`DZC-${String(n).padStart(2,'0')}-01`);assert.equal(matches[0].sourceFloor,'Zemin');}
 assert.equal(a.plans.filter(p=>matchesAddressGroup(p,'UR1')).length,17);
 assert.equal(a.plans.filter(p=>matchesAddressGroup(p,'DZC-2')).length,0);
});
test('staff Excel fourth column is original target SKU stock, not cumulative or other SKU stock',()=>{
 const a=run([row('DZC-05-01',2),row('UR2-01',3),row('DZC-21-01',20),row('DZC-21-01',100,{MalzemeSKU:'OTHER'})]);
 assert.deepEqual(a.plans.map(p=>p.targetReportStock),[20,20]);assert.deepEqual(a.plans.map(p=>p.targetStock),[20,22]);
 const wb=readWorkbook(exportWorkbook(staffRows(a.plans)),'staff.xlsx');const grid=XLSX.utils.sheet_to_json(wb.Sheets.Rapor,{header:1});
 assert.deepEqual(grid[0],transferColumns.map(c=>c.label));assert.equal((grid[1] as unknown[])[3],20);assert.equal((grid[2] as unknown[])[3],20);assert.equal((grid[2] as unknown[])[1],3);
});
import { emptyAddresses } from '../lib/warehouse/availability';
test('explicit zero addresses need no master, mixed stock is not empty and depots stay distinct',()=>{
 const a=run([row('UR1-01',0),row('UR1-01',0,{MalzemeSKU:'OTHER'}),row('UR2-01',0),row('UR2-01',4,{MalzemeSKU:'OTHER'}),row('UR1-01',3,{DepoKod:'D2'})]);
 const zero=emptyAddresses(a,[],false);assert.equal(zero.length,1);assert.equal(zero[0].warehouse,'D1');assert.equal(zero[0].address,'UR1-01');assert.equal(zero[0].quantity,0);assert.equal(zero[0].evidence,'Raporda 0 adet');
 const masters=[addr('UR1-01'),addr('UR3-01'),addr('UR4-01',{active:false}),addr('UR5-01',{warehouse:'D3'})];
 assert.equal(emptyAddresses(a,masters,false).length,1);assert.equal(emptyAddresses(a,masters,true).length,2);
 const output=readWorkbook(exportWorkbook(zero.map(r=>({'Adres':r.address,'Stok adedi':r.quantity,'Tespit yöntemi':r.evidence}))),'zero.xlsx');assert.equal(output.Sheets.Rapor.B2.v,0);assert.equal(output.Sheets.Rapor.B2.t,'n');
});
import { inferredEmptyAddresses } from '../lib/warehouse/availability';
test('inferred vacancies are internal same-series gaps only, never proven zero stock',()=>{
 const a=run([row('DZC-1-01',3),row('DZC-1-03',4),row('DZC-1-3',2),row('0F1-01-1-1',1),row('0F1-01-1-3',1),row('DZC-1-02',9,{DepoKod:'D2'}),row('BPC-1',1),row('BPC-3',1)]);
 const result=inferredEmptyAddresses(a);assert.equal(result.truncated,false);assert.deepEqual(result.rows.map(p=>[p.warehouse,p.address]),[['D1','DZC-1-2'],['D1','0F1-01-1-2']]);assert.ok(result.rows.every(p=>p.quantity==='Bilinmiyor'));
 assert.equal(inferredEmptyAddresses(run([row('DZC-1-01',1),row('DZC-1-20000',1)])).rows.length,10000);
});
import {parseDT,dtDeadline,dtRemaining,siblingAddresses} from '../lib/warehouse/dt';
test('DT dates use next day Turkey deadline, preserve missing dates and exclude virtual stock',()=>{
 const h=['BPC','HB SKU','Stok','Tarih','Firma','Depo','Stok Tipi'];const r=(dt:string,date:unknown,type='Fiziksel Stok')=>[dt,'00123',5,date,'M1','D1',type];
 const parsed=parseDT([h,r('DT001',46353),r('DTARZ1','30.11.2026'),r('DTOPS1',''),r('DT001',46353,'Sanal Stok'),r('BPC1',46353)]);assert.equal(parsed.length,3);assert.equal(parsed[0].date,'2026-11-27');assert.equal(new Date(dtDeadline(parsed[1].date,15)!).toISOString(),'2026-12-01T12:00:00.000Z');assert.equal(dtDeadline('',15),null);assert.equal(dtRemaining(dtDeadline('2026-11-30',15),Date.parse('2026-12-01T10:00:00Z')),'Kalan: 2 sa 0 dk');assert.match(dtRemaining(dtDeadline('2026-11-30',3),Date.parse('2026-12-01T10:00:00Z')),/Gecikti/);
 const a=run([row('UR1-01',20),row('UR2-01',30,{Mechant:'OTHER'}),row('UR3-01',40,{DepoKod:'D2'}),row('DT001',10),row('BAD',5,{BolgeTipi:'Hasarlı'})]);assert.deepEqual(siblingAddresses(a,'00123','D1','M1').map(p=>p.address),['UR1-01']);
});
test('DT SKU lookup works without mandatory depot selection and optional filters retain ownership',()=>{
 const a=run([row('UR1-01',20),row('UR2-01',30,{Mechant:'OTHER'}),row('UR3-01',40,{DepoKod:'D2'}),row('DT001',10),row('UR4-01',1,{MalzemeSKU:'OTHER-SKU'}),row('UR5-01',0)]);
 const all=siblingAddresses(a,'00123');assert.equal(all.length,3);assert.deepEqual(all.map(p=>p.quantity),[40,30,20]);assert.equal(siblingAddresses(a,'00123','D1').length,2);assert.equal(siblingAddresses(a,'00123','D1','M1').length,1);assert.equal(siblingAddresses(a,'123').length,0);
});
import {dtSiblingColumns,dtSiblingCells} from '../lib/warehouse/dt-view';
test('DT paired address columns keep numeric counts and blank missing siblings in Excel',()=>{
 const siblings=siblingAddresses(run([row('0DZC4-10-10',10),row('DZC-3-120',20)]),'00123');const cols=dtSiblingColumns(2);assert.deepEqual(cols.slice(0,4).map(c=>c.label),['DT','SKU','Ürün adı','DT adedi']);assert.deepEqual(cols.slice(4,8).map(c=>c.label),['Kardeş Adresi 1','Kardeş adresi adeti 1','Kardeş Adresi 2','Kardeş adresi adeti 2']);
 const cells=dtSiblingCells(siblings,true);assert.equal(cells.address1,'DZC-3-120');assert.equal(cells.stock1,20);assert.equal(cells.stock2,10);const wb=readWorkbook(exportWorkbook([Object.fromEntries(cols.map(c=>[c.label,cells[c.key]??'']))]),'dt.xlsx');assert.equal(wb.Sheets.Rapor.F2.t,'n');assert.equal(wb.Sheets.Rapor.F2.v,20);assert.equal(dtSiblingCells([],true).stock1,undefined);
});
import {parseTransfers,employeeSummary} from '../lib/warehouse/transfers';
test('transfer parser retains repeated movements, dates and numeric counts; employee summary counts distinct days',()=>{
 const headers=['Merchant','Depo_Adi','IslemTarihi','Saat','name','ProductSku','kaynak_adres_sepet','hedef_adres_sepet','Miktar','Kullanici'];
 const r=['M','D','09.11.2026','00:12','Ürün','00123','DT001','UR1-01',3,'Test'];
 const rows=parseTransfers([headers,r,r,[...r.slice(0,2),'10.11.2026',...r.slice(3)]]);assert.equal(rows.length,3);assert.equal(rows[0].sku,'00123');assert.equal(rows[0].date,'2026-11-09');const s=employeeSummary(rows)[0];assert.equal(s.quantity,9);assert.equal(s.lines,3);assert.equal(s.dayCount,2);assert.equal(s.skuCount,1);assert.equal(s.routeCount,1);
 assert.throws(()=>parseTransfers([headers,[...r.slice(0,2),'31.11.2026',...r.slice(3)]]),/tarih/);assert.equal(employeeSummary(rows.filter(p=>p.date==='2026-11-10'))[0].quantity,3);
});
