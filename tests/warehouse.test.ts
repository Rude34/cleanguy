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
import {randomBytes} from 'node:crypto';
import {POST,DELETE} from '../app/api/warehouse/session/route';
import {COOKIE,SESSION_SECONDS} from '../lib/warehouse/auth';

test('warehouse sessions fail closed and rotate with either credential',async()=>{
 const fake=()=>randomBytes(32).toString('hex');
 const password=fake(),secret=fake();
 const request=(value:string)=>new Request('http://localhost/api/warehouse/session',{
  method:'POST',headers:{origin:'http://localhost','content-type':'application/json'},
  body:JSON.stringify({password:value})
 });
 const setConfig=(pass?:string,key?:string)=>{
  if(pass===undefined)delete process.env.WAREHOUSE_ACCESS_PASSWORD;
  else process.env.WAREHOUSE_ACCESS_PASSWORD=pass;
  if(key===undefined)delete process.env.WAREHOUSE_SESSION_SECRET;
  else process.env.WAREHOUSE_SESSION_SECRET=key;
 };
 try{
  setConfig(password,secret);
  const token=issueSession(1000);
  assert.equal(validSession(token,1001),true);
  assert.equal(validSession(undefined),false);
  assert.equal(validSession(token+'x',1001),false);
  assert.equal(validSession(token,1000+8*3600000),false);
  for(const invalid of [undefined,'',' '.repeat(40),'short']){
   for(const [pass,key] of [[invalid,secret],[password,invalid]]){
    setConfig(pass,key);
    assert.equal(configured(),false);
    assert.equal(passwordMatches(password),false);
    assert.throws(()=>issueSession());
    assert.equal(validSession(token,1001),false);
    const denied=await POST(request(password));
    assert.equal(denied.status,503);
    assert.equal(denied.headers.has('set-cookie'),false);
   }
  }
  setConfig(password,password);
  assert.equal(configured(),false);
  setConfig(password,secret);
  const wrong=await POST(request(fake()));
  assert.equal(wrong.status,401);
  assert.equal(wrong.headers.has('set-cookie'),false);
  const ok=await POST(request(password));
  assert.equal(ok.status,200);
  const cookie=ok.cookies.get(COOKIE);
  assert.ok(cookie);
  assert.equal(cookie.httpOnly,true);
  assert.equal(cookie.sameSite,'strict');
  assert.equal(cookie.path,'/warehouse-management');
  assert.equal(cookie.maxAge,SESSION_SECONDS);
  assert.equal(SESSION_SECONDS,28800);
  assert.equal(validSession(cookie.value),true);
  setConfig(password,fake());
  assert.equal(validSession(cookie.value),false);
  setConfig(fake(),secret);
  assert.equal(validSession(cookie.value),false);
  const logout=await DELETE(new Request('http://localhost/api/warehouse/session',{method:'DELETE',headers:{origin:'http://localhost'}}));
  assert.equal(logout.cookies.get(COOKIE)?.maxAge,0);
 }finally{setConfig();}
});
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
 assert.equal(emptyAddresses(a,masters,false).length,0);assert.equal(emptyAddresses(a,masters,true).length,2);
 const output=readWorkbook(exportWorkbook(zero.map(r=>({'Adres':r.address,'Stok adedi':r.quantity,'Tespit yöntemi':r.evidence}))),'zero.xlsx');assert.equal(output.Sheets.Rapor.B2.v,0);assert.equal(output.Sheets.Rapor.B2.t,'n');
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
import {parseTransfers,employeeSummary,readTransfers} from '../lib/warehouse/transfers';
test('transfer parser retains repeated movements, dates and numeric counts; employee summary counts distinct days',()=>{
 const headers=['Merchant','Depo_Adi','IslemTarihi','Saat','name','ProductSku','kaynak_adres_sepet','hedef_adres_sepet','Miktar','Kullanici'];
 const r=['M','D','09.11.2026','00:12','Ürün','00123','DT001','UR1-01',3,'Test'];
 const rows=parseTransfers([headers,r,r,[...r.slice(0,2),'10.11.2026',...r.slice(3)]]);assert.equal(rows.length,3);assert.equal(rows[0].sku,'00123');assert.equal(rows[0].date,'2026-11-09');const s=employeeSummary(rows)[0];assert.equal(s.quantity,9);assert.equal(s.lines,3);assert.equal(s.dayCount,2);assert.equal(s.skuCount,1);assert.equal(s.routeCount,1);
 assert.throws(()=>parseTransfers([headers,[...r.slice(0,2),'31.11.2026',...r.slice(3)]]),/tarih/);assert.equal(employeeSummary(rows.filter(p=>p.date==='2026-11-10'))[0].quantity,3);
});

import {parseAddressPlan} from '../lib/warehouse/address-plan';
test('real address plan defines vacancy universe and route metadata; absent numbers never invented',()=>{
 const m=[['Adres','Kat','RotaSira','IkmalKaynagi','Zone','AdresSinifi','Kaynak'],['DZC-1-01','Zemin',2,1,'Alan','Palet','plan.xlsx'],['DZC-1-03','Zemin',1,0,'Alan','Raf','plan.xlsx']];
 const plan=parseAddressPlan(m,'D1');const a=run([row('DZC-1-01',10),row('UNKNOWN',0)]);const empty=emptyAddresses(a,plan,true);assert.equal(empty.length,1);assert.equal(empty[0].address,'DZC-1-03');assert.equal(empty[0].route,1);assert.equal(empty[0].type,'Raf');assert.equal(emptyAddresses(a,plan,false).length,0);assert.throws(()=>parseAddressPlan(m,''),/deposunu/);
});
import savedDuzcePlan from '../lib/warehouse/duzce-address-plan.json';
test('saved real Duzce plan supplies addresses automatically and never applies to another depot',()=>{
 assert.equal(savedDuzcePlan.length,8047);assert.equal(new Set(savedDuzcePlan.map(p=>p.address)).size,8047);assert.ok(savedDuzcePlan.every(p=>p.warehouse==='8107'));
 const first=savedDuzcePlan[0];const a=run([row(first.address,10,{DepoKod:'8107'})]);const empty=emptyAddresses(a,savedDuzcePlan,true);assert.equal(empty.length,8046);assert.ok(empty.every(p=>p.address!==first.address));assert.equal(emptyAddresses(run([row(first.address,10,{DepoKod:'OTHER'})]),savedDuzcePlan,true).length,0);
});
import {storageKind,compatibleStorage,type MergeMode} from '../lib/warehouse/merge-mode';
test('rack and pallet modes replan before locking addresses, including directional mixed moves',()=>{
 for(const address of ['0F1-01','0G7-01','0H2-01','UR4-01'])assert.equal(storageKind(address),'Raf');for(const address of ['0DZC1-01-01','0DZC-BLK-01','DZC-21-01'])assert.equal(storageKind(address),'Palet');
 const data=[row('0F1-01',2),row('UR1-01',10),row('DZC-1-01',100),row('0DZC1-01-01',5)];
 const rack=analyze(data,[],{...DEFAULT_SETTINGS,mergeMode:'rack'});assert.equal(rack.plans.length,1);assert.equal(rack.plans[0].target,'UR1-01');
 const pallet=analyze(data,[],{...DEFAULT_SETTINGS,mergeMode:'pallet'});assert.equal(pallet.plans.length,1);assert.equal(pallet.plans[0].source,'0DZC1-01-01');
 for(const mode of ['all','rack','pallet','mixed','rack-to-pallet','pallet-to-rack'] as MergeMode[]){const a=analyze(data,[],{...DEFAULT_SETTINGS,mergeMode:mode});assert.ok(a.plans.length>0);assert.ok(a.plans.every(p=>compatibleStorage(p.source,p.target,mode)&&p.sourceStock<p.targetReportStock));}
});
import {compatibleFloors,type FloorMode} from '../lib/warehouse/merge-mode';
test('floor scopes replan same-SKU transfers and combine with rack/pallet rules',()=>{
 const data=[row('0F1-01',2),row('UR1-01',10),row('0DZC1-01-01',100),row('DZC-1-01',5)];
 for(const mode of ['all','same','cross','lower-to-ground','ground-to-lower'] as FloorMode[]){const a=analyze(data,[],{...DEFAULT_SETTINGS,floorMode:mode});assert.ok(a.plans.length>0);assert.ok(a.plans.every(p=>compatibleFloors(p.sourceFloor,p.targetFloor,mode)&&p.sourceStock<p.targetReportStock));}
 const rack=analyze(data,[],{...DEFAULT_SETTINGS,floorMode:'cross',mergeMode:'rack'});assert.equal(rack.plans.length,1);assert.equal(rack.plans[0].source,'0F1-01');assert.equal(rack.plans[0].target,'UR1-01');
 assert.equal(analyze([row('0F1-01',2),row('0F2-01',10)],[],{...DEFAULT_SETTINGS,floorMode:'cross'}).plans.length,0);
 assert.equal(analyze([row('0F1-01',2),row('UR1-01',10,{MalzemeSKU:'OTHER'})],[],{...DEFAULT_SETTINGS,floorMode:'cross'}).plans.length,0);
});
import {detectReport} from '../lib/warehouse/report-detection';
test('startup detects and validates report content independently of filename',()=>{
 const stock=exportWorkbook([{...row('UR1-01',3),Miktar:3,RezerveMiktar:0}]);assert.equal(detectReport(stock,'anything.xlsx').kind,'stock');
 const dt=exportWorkbook([{BPC:'DT001','HB SKU':'00123',Stok:3,Tarih:'01.12.2026',Firma:'M1',Depo:'D1','Stok Tipi':'Fiziksel Stok'}]);assert.equal(detectReport(dt,'anything.xlsx').kind,'dt');
 const transfer=exportWorkbook([{Merchant:'M1',Depo_Adi:'D1',IslemTarihi:'01.12.2026',Saat:'12:00',name:'Ürün',ProductSku:'00123',kaynak_adres_sepet:'DT001',hedef_adres_sepet:'UR1-01',Miktar:3,Kullanici:'Test'}]);assert.equal(detectReport(transfer,'anything.xlsx').kind,'transfers');
 assert.throws(()=>detectReport(exportWorkbook([{hello:'world'}]),'unknown.xlsx'),/tanınamadı/);
 const invalid=exportWorkbook([{...row('UR1-01',3),Miktar:-3,RezerveMiktar:0}]);assert.throws(()=>detectReport(invalid,'bad.xlsx'),/negatif/);
});
import {reportFileError} from '../lib/warehouse/report-file';
test('upload selection accepts batches up to three and rejects empty, oversized and wrong-format files',()=>{
 assert.equal(reportFileError([{name:'STOK.XLSX',size:123}]),null);
 assert.match(reportFileError([{name:'empty.xlsx',size:0}])!,/boş/);
 assert.match(reportFileError([{name:'report.exe',size:10}])!,/Excel/);
 assert.equal(reportFileError([{name:'a.xlsx',size:1},{name:'b.xlsx',size:1}]),null);
 assert.match(reportFileError(Array.from({length:5},()=>({name:'a.xlsx',size:1})))!,/4 rapor/);
 assert.equal(reportFileError([{name:'limit.csv',size:100*1024*1024}]),null);
 assert.match(reportFileError([{name:'big.csv',size:100*1024*1024+1}])!,/100 MB/);
});

import {mergeReports,type SavedReport} from '../lib/warehouse/storage';
test('report batches replace matching types, retain others and reject ambiguous batches',()=>{
 const report=(kind:SavedReport['kind'],name:string):SavedReport=>({kind,file:new File(['data'],name),sheet:'Sheet1',savedAt:'2026-12-02'});
 const stock=report('stock','old.xlsx'),dt=report('dt','dt.xlsx'),replacement=report('stock','new.xlsx'),transfers=report('transfers','transfer.xlsx');
 assert.deepEqual(mergeReports([stock,dt],[replacement,transfers]),[dt,replacement,transfers]);
 assert.throws(()=>mergeReports([stock],[replacement,stock]),/Aynı türde/);
 assert.equal(stock.file.name,'old.xlsx');
});

import {dtSummary,dtPeriodsFor,dtNotice} from '../lib/warehouse/dt-summary';
test('DT summary totals physical quantities and counts distinct DTs per prefix',()=>{
 const cards=dtSummary([{dt:'DT001',quantity:10},{dt:'DT001',quantity:5},{dt:'DTARZ1',quantity:7},{dt:'DTOPS1',quantity:3}]);
 assert.deepEqual(cards.map(c=>[c.quantity,c.count]),[[25,3],[15,1],[7,1],[3,1]]);
 assert.deepEqual(dtSummary([]).map(c=>[c.quantity,c.count]),[[0,0],[0,0],[0,0],[0,0]]);
});

import {appendReportFiles} from '../lib/warehouse/report-file';
import {BodyTooLarge,readLimitedJson} from '../lib/warehouse/request-body';
test('report queue appends drops, deduplicates and preserves queue on overflow',()=>{
 const file=(name:string)=>({name,size:10,lastModified:1});const a=file('zlx.xlsx'),b=file('dt.xlsx'),c=file('transfers.xlsx');
 const queue=appendReportFiles(appendReportFiles([a],[b]),[c,a]);assert.deepEqual(queue,[a,b,c]);
 assert.throws(()=>appendReportFiles(queue,[file('extra.xlsx'),file('fifth.xlsx')]),/4 rapor/);assert.equal(queue.length,3);
});
test('login body enforces actual bytes even without content length',async()=>{
 assert.deepEqual(await readLimitedJson(new Request('https://example.com',{method:'POST',body:'{"password":"abc"}'})),{password:'abc'});
 await assert.rejects(readLimitedJson(new Request('https://example.com',{method:'POST',body:'x'.repeat(4097)})),BodyTooLarge);
 await assert.rejects(readLimitedJson(new Request('https://example.com',{method:'POST',body:'bad json'})),SyntaxError);
});
test('Excel exports formula-looking input as literal text',()=>{
 const book=XLSX.read(exportWorkbook([{value:'=HYPERLINK("https://example.com")'}]),{type:'array',cellFormula:true});
 assert.equal(book.Sheets.Rapor.A2.t,'s');assert.equal(book.Sheets.Rapor.A2.f,undefined);
});

import {getGuideBySlug} from '../text/lib/guides';
test('guide lookup accepts only known local slugs',()=>{
 for(const slug of ['../../outside','..\\outside','%2e%2e%2foutside','missing-guide'])assert.equal(getGuideBySlug(slug),null);
});

import {canonicalAddress,transferKind,periodRange,summarizeTeam,transferKinds} from '../lib/warehouse/team-report';
import {exportReport} from '../lib/warehouse/files';
test('team categories require storage destination and prioritize ARZ/OPS over DT',()=>{
 const addresses=new Set(['0DZC4-10-10','UR1-01']);
 const kind=(source:string,target='UR1-01')=>transferKind({source,target},addresses);
 assert.equal(kind('DT001'),'receipt');assert.equal(kind('DTARZ001'),'returns');assert.equal(kind('DTOPS001'),'ops');
 assert.equal(kind('0DZC4.10.10'),'internal');assert.equal(kind('UR1-01'),'other');
 assert.equal(kind('DT001','DTARZ001'),'other');assert.equal(kind('UNKNOWN'),'other');assert.equal(kind('DT001','UNKNOWN'),'other');
 assert.equal(canonicalAddress(' ur1.01 '),'UR1-01');
});
test('weekly report uses Monday through Sunday across year boundaries',()=>{
 assert.deepEqual(periodRange('2026-11-15','week'),{from:'2026-11-09',to:'2026-11-15'});
 assert.deepEqual(periodRange('2027-01-01','week'),{from:'2026-12-28',to:'2027-01-03'});
 assert.deepEqual(periodRange('2026-12-02','day'),{from:'2026-12-02',to:'2026-12-02'});
});
test('team category, daily, employee and product totals reconcile with movement volume',()=>{
 const base={id:'1',merchant:'M',depot:'D',date:'2026-11-09',time:'12:00',sku:'001',product:'Ürün',source:'DT1',target:'UR1-01',employee:'Ali'};
 const rows=([{...base,kind:'receipt',quantity:10},{...base,kind:'returns',quantity:3},{...base,employee:'Ayşe',date:'2026-11-10',kind:'ops',quantity:7},{...base,kind:'internal',quantity:5},{...base,kind:'other',quantity:2}] as const).map(r=>({...r,category:transferKinds[r.kind]}));
 const result=summarizeTeam(rows);assert.equal(result.quantity,27);assert.equal(result.lines,5);assert.equal(result.skuCount,1);
 for(const list of [result.categories,result.employees,result.products,result.days])assert.equal(list.reduce((n,r)=>n+r.quantity,0),27);
 const workbook=XLSX.read(exportReport([{name:'Özet',rows:[{Adet:result.quantity}]},{name:'Hareketler',rows}]),{type:'array'});
 assert.deepEqual(workbook.SheetNames,['Özet','Hareketler']);assert.equal(workbook.Sheets['Özet'].A2.v,27);assert.equal(workbook.Sheets.Hareketler['!autofilter']?.ref!==undefined,true);
});

import {shiftOf,crewReport,crewTotals,parseAssignments,crewOf} from '../lib/warehouse/shifts';
test('shift boundaries follow the report calendar day and half-open eight-hour windows',()=>{
 assert.equal(shiftOf('00:00:00'),'00:00–08:00');assert.equal(shiftOf('07:59:59'),'00:00–08:00');assert.equal(shiftOf('8:00'),'08:00–16:00');assert.equal(shiftOf('15:59:59'),'08:00–16:00');assert.equal(shiftOf('16:00:00'),'16:00–00:00');assert.equal(shiftOf('23:59:59'),'16:00–00:00');
});
test('crew comparisons deduplicate DTs within groups while preserving product volume',()=>{
 const base={id:'1',merchant:'M',depot:'D',date:'2026-12-02',time:'08:00',sku:'001',product:'Ürün',source:'DT001',target:'UR1-01',employee:'Ali',quantity:10,kind:'receipt' as const,category:transferKinds.receipt};
 const rows=[base,{...base,sku:'002',time:'16:00'},{...base,employee:'Ayşe',time:'00:00'},{...base,employee:'Belirsiz',source:'DTARZ1',kind:'returns' as const,category:transferKinds.returns}];
 const roles={Ali:'transport',Ayşe:'forklift'} as const;
 const totals=crewTotals(rows,roles);assert.equal(totals[0].dtCount,1);assert.equal(totals[0].dtQuantity,20);assert.equal(totals[1].dtCount,1);assert.equal(totals[2].dtCount,1);
 const daily=crewReport(rows,roles);assert.equal(daily.find(r=>r.crew==='Nakil ekibi')?.dtCount,1);
 const shifts=crewReport(rows,roles,true);assert.equal(shifts.filter(r=>r.crew==='Nakil ekibi').length,2);assert.equal(shifts.find(r=>r.crew==='Forklift')?.date,'2026-12-02');
 assert.equal(shifts.reduce((n,r)=>n+r.quantity,0),40);assert.equal(daily.reduce((n,r)=>n+r.quantity,0),40);
 assert.equal(crewOf('Belirsiz',roles),'unassigned');assert.deepEqual(parseAssignments('{"Ali":"transport","Ayşe":"forklift","X":"invalid"}'),roles);assert.throws(()=>parseAssignments('[]'));
});

import {parseAlt,matchAlt} from '../lib/warehouse/alt-sum';
import {evaluate,altSheets} from '../lib/warehouse/alt-result';
const altData={Lokasyon:'Alt-Kat-Sum','HB SKU':'00123',Barkod:'00001',Açıklama:'Şampuan',Zone:'Bakım',Durum:'Aktif','Stok Tipi':'Fiziksel Stok',Stok:3};
function altTest(name='Şampuan'){
 const book=readWorkbook(exportWorkbook([{...altData,Açıklama:name}]),'alt.xlsx');
 return matchAlt(parseAlt(workbookMatrix(book,book.SheetNames[0])),[row('UR1-01',15),row('DZC-2-10',5)])[0];
}
test('Alt-Kat-Sum stock detail is separate from DT, preserves SKU and virtual quantities',()=>{
 const file=exportWorkbook([altData,{...altData,Stok:2},{...altData,'Stok Tipi':'Sanal Stok',Stok:4},{...altData,Lokasyon:'KAYIP'}]);
 assert.equal(detectReport(file,'stok.xlsx').kind,'alt');
 assert.equal(detectReport(exportWorkbook([{...altData,BPC:'DT001',Tarih:'2026-12-12',Firma:'F',Depo:'D'}]),'dt.xlsx').kind,'dt');
 const book=readWorkbook(file,'stok.xlsx');
 const items=parseAlt(workbookMatrix(book,book.SheetNames[0]));
 assert.equal(items.length,1);assert.equal(items[0].physical,5);assert.equal(items[0].virtual,4);
 const [p]=matchAlt(items,['Alt-Kat-Sum','KAYIP','DEPO-HASARLI','DTARZ1','OPS','BPC1','SHP00001','UR1-01','UR1-01'].map(a=>row(a,3)));
 assert.deepEqual(p.addresses,[{address:'UR1-01',stock:6}]);
 const r=evaluate(p,{answer:'Evet'});
 assert.equal(r.suggestions.get('Denkleştirilebilir'),5);assert.equal(r.suggestions.get('Manuel Kontrol'),4);
});
test('ZLX addresses alone do not imply transfer or loss, and decisions replace each other',()=>{
 const p=altTest();
 assert.equal(evaluate(p).summary,'Karar bekliyor · 3');
 assert.equal(evaluate(p,{answer:'Evet'}).summary,'Denkleştirilebilir · 3');
 const partial=evaluate(p,{answer:'Evet',quantity:2});
 assert.equal(partial.balance,2);assert.equal(partial.suggestions.get('Karar bekliyor'),1);
 const done=evaluate(p,{answer:'Hayır'});
 assert.equal(done.summary,'DEPO-HASARLI · 3');assert.equal(done.balance,0);
 const book=XLSX.read(exportReport(altSheets([done])),{type:'array'});
 assert.equal(book.Sheets['ZLX adresleri'].B2.v,'UR1-01');
 assert.equal(book.Sheets['ZLX adresleri'].C2.v,15);
 assert.equal(book.Sheets['ZLX adresleri'].C3.v,5);
 assert.equal(book.Sheets['Alt-Kat-Sum'].J2.v,'Hayır');
});
test('Only an explicit negative decision triggers classification, including without a sibling',()=>{
 for(const [name,action] of [['Matkap','KAYIP'],['Toz deterjan','DEPO-HASARLI'],['Ürün','Manuel Kontrol'],['Elektronik sıvı sabun','Manuel Kontrol']]){
  const p={...altTest(name),addresses:[],virtual:2};
  const r=evaluate(p,{answer:'Hayır'});
  assert.equal(r.suggestions.get(action),action==='Manuel Kontrol'?5:3);
  assert.equal(r.balance,0);
  assert.equal(evaluate(p).suggestions.get('Karar bekliyor'),3);
 }
});

test('Paper and health products suggest damage only after a negative decision',()=>{
 for(const name of ['PEÇETE','Sofra Peçetesi','Islak Mendil','Yara Bandı','Sağlık Ürünleri','Tıbbi Maske']){
  const p=altTest(name);
  assert.equal(evaluate(p,{answer:'Hayır'}).summary,'DEPO-HASARLI · 3');
  assert.equal(evaluate(p,{answer:'Evet'}).summary,'Denkleştirilebilir · 3');
 }
 const generic=altTest('Ürün');
 assert.equal(evaluate({...generic,zone:'SAĞLIK'},{answer:'Hayır'}).summary,'DEPO-HASARLI · 3');
 assert.equal(evaluate({...generic,category:'Kağıt Peçete'},{answer:'Hayır'}).summary,'DEPO-HASARLI · 3');
 assert.equal(evaluate(altTest('Peçetelik'),{answer:'Hayır'}).summary,'Manuel Kontrol · 3');
});

import {summarizeDaily,dailyDocument} from '../lib/warehouse/daily-report';
test('daily report sums quantities by source, isolates dates and shifts, counts unique SKUs',()=>{
 const date='2026-12-12';
 const move=(source:string,quantity:number,time='08:00',sku='A')=>({
  id:source,source,target:'UR1-01',date,time,sku,quantity,employee:'Test',product:'Ürün',merchant:'M',depot:'D'
 });
 const items=[move('dt001',12),move('DTOPS1',3),move('DTARZ1',7,'15:59','B'),move('DT002',4,'16:00'),
  move('DT99',20),move('UR2',40),{...move('DT001',80),date:'2026-12-11'}, {...move('UR3',99),target:'DT001'}];
 const addresses=new Set(['UR1-01','UR2']);
 const report=summarizeDaily(items,date,'08:00–16:00',addresses);
 assert.deepEqual(report.groups.map(g=>g.quantity),[12,3,7,40]);
 assert.equal(report.skuCount,2);assert.equal(report.total,62);
 assert.equal(summarizeDaily(items,date,'',addresses).total,66);
 assert.equal(summarizeDaily(items,date,'00:00–08:00',addresses).total,0);
 const doc=dailyDocument(report,date,'08:00–16:00','Raflar boşaltıldı.\n\n- Sayım tamamlandı.');
 assert.deepEqual(doc.tasks,['Raflar boşaltıldı.','Sayım tamamlandı.']);
 assert.match(doc.text,/12 Aralık 2026/);assert.match(doc.text,/Toplam 62 adet/);
 const onlyInternal=summarizeDaily([move('UR2',40),move('UR1.01',8),move('OPS',12),{...move('UR2',9),target:'DT001'}],date,'',addresses);
 assert.equal(onlyInternal.total,40);
 assert.equal(onlyInternal.movements.length,1);
 assert.match(dailyDocument(onlyInternal,date,'','').text,/Depo içi yapılan transfer — 40 adet/);
});

const transferHeader=['Merchant','Depo_Adi','IslemTarihi','Saat','name','ProductSku','kaynak_adres_sepet','hedef_adres_sepet','Miktar','Kullanici'];
const transferLine=(date:unknown,time:unknown='08:05')=>['M','D',date,time,'Ürün','00123','DT001','UR1-01',3,'Test'];
test('transfer dates prefer month-first, infer a legacy slash order and validate leap days',()=>{
 const dates=(...values:string[])=>parseTransfers([transferHeader,...values.map(v=>transferLine(v))]).map(r=>r.date);
 assert.deepEqual(dates('12/14/2026','14/12/2026','14.12.2026','2026-12-14'),Array(4).fill('2026-12-14'));
 assert.deepEqual(dates('01/02/2026'),['2026-01-02']);
 assert.deepEqual(dates('01/02/2026','14/12/2026'),['2026-02-01','2026-12-14']);
 assert.deepEqual(dates('14/12/2026','01/02/2026','12/14/2026'),['2026-12-14','2026-01-02','2026-12-14']);
 assert.deepEqual(dates('02/29/2024','29.02.2024'),['2024-02-29','2024-02-29']);
 assert.throws(()=>dates('02/29/2026'),/Satır 2: geçersiz işlem tarihi.*02\/29\/2026/);
});
test('transfer import preserves valid rows around a bad Excel row and reports raw values',()=>{
 const matrix=[transferHeader,...Array.from({length:649},()=>transferLine('12/14/2026')),transferLine(' 02/30/2026 '),transferLine('2026-12-15','00:05'),transferLine('2026-12-15','25:01')];
 const result=readTransfers(matrix);
 assert.equal(result.rows.length,650);
 assert.equal(result.rows.at(-1)?.time,'00:05');
 assert.match(result.issues[0],/Satır 651: geçersiz işlem tarihi.*" 02\/30\/2026 "/);
 assert.match(result.issues[1],/Satır 653: geçersiz saat.*25:01/);
 assert.equal(employeeSummary(result.rows)[0].quantity,1950);
});
test('formatted serial dates survive detection and import with both Excel epochs and no timezone conversion',()=>{
 for(const date1904 of [false,true]){
  const book=XLSX.utils.book_new();
  book.Workbook={WBProps:{date1904}};
  const serial=46342-(date1904?1462:0);
  const ws=XLSX.utils.aoa_to_sheet([]);
  XLSX.utils.sheet_add_aoa(ws,[transferHeader,transferLine(serial+0.99,0.5),transferLine('bad'),transferLine('11/17/2026','23:59')],{origin:'B4'});
  ws.D5.z='m/d/yy';ws.E5.z='hh:mm';
  XLSX.utils.book_append_sheet(book,ws,'Transfer');
  const buffer=XLSX.write(book,{type:'array',bookType:'xlsx'});
  assert.equal(detectReport(buffer,'rapor.xlsx').skipped,1);
  const loaded=readWorkbook(buffer,'rapor.xlsx');
  const result=readTransfers(workbookMatrix(loaded,'Transfer'),loaded,'Transfer');
  assert.deepEqual(result.rows.map(r=>[r.date,r.time]),[['2026-11-16','12:00'],['2026-11-17','23:59']]);
  assert.match(result.issues[0],/Satır 6:.*bad/);
 }
 assert.throws(()=>parseTransfers([transferHeader,transferLine(60)]),/geçersiz işlem tarihi.*60/);
});

test('DT deadline filters use Istanbul calendar days and keep overdue today visible until midnight',()=>{
 const item=(date:string)=>({dt:'DT001',quantity:2,due:dtDeadline(date,15)??0});
 const rows=['2026-12-13','2026-12-14','2026-12-15','2026-12-16',''].map(item);
 const groups=dtPeriodsFor(rows,Date.parse('2026-12-15T20:59:59Z'));
 assert.deepEqual([groups.past,groups.today,groups.tomorrow,groups.future,groups.unknown],rows.map(r=>[r]));
 assert.equal(dtNotice(groups),'');
 assert.equal(dtPeriodsFor(rows,Date.parse('2026-12-15T21:00:00Z')).today[0],rows[2]);
 const notice=(dates:string[])=>dtNotice(dtPeriodsFor(dates.map(item),Date.parse('2026-12-15T09:00:00Z')));
 assert.equal(notice(['2026-12-15']),'Bugün DT yok.');
 assert.equal(notice(['2026-12-13']),'Bugün ve ileri tarihlerde adetli DT yok.');
 assert.match(notice(['']),/eksik/);
});
test('DT handles month-first days over 12 and reports zero physical stock without rejecting the workbook',()=>{
 const headers=['BPC','HB SKU','Stok','Tarih','Firma','Depo','Stok Tipi'];
 const r=['DT001','SKU',2,'12/14/2026','M','D','Fiziksel Stok'];
 assert.equal(parseDT([headers,r])[0].date,'2026-12-14');
 assert.deepEqual(parseDT([headers,[...r.slice(0,2),0,...r.slice(3)]]),[]);
});

import {snapshot, validSnapshot,lowStock} from '../lib/warehouse/nakil';
test('nakil snapshot uses planned vacancies, low stock and original destination quantities',()=>{
 const analysis=run([row('0F1-01',2),row('DZC-1-02',20)]);
 const data=snapshot(analysis,[addr('0F1-01'),addr('DZC-1-02'),addr('UR1-03')],new Date().toISOString());
 assert.ok(validSnapshot(data));
 assert.equal(data.fullStock,true);
 assert.deepEqual(data.addresses,[['UR1-03',0],['0F1-01',2],['DZC-1-02',20]]);
 assert.deepEqual(data.addresses.filter(r=>lowStock(r[1],19)),[['0F1-01',2]]);
 assert.deepEqual(data.addresses.filter(r=>lowStock(r[1],20)),[['0F1-01',2],['DZC-1-02',20]]);
 assert.ok(!lowStock(2,2.5));
 assert.ok(!validSnapshot({...data,addresses:[['UR1-03',-1]]}));
 assert.deepEqual(data.plans,[['0F1-01','DZC-1-02',2,20,'00123','Ürün']]);
 assert.throws(()=>snapshot(analysis,[addr('UR1-03',{warehouse:'D2'})],data.loaded));
});

import {mobilePlans} from '../lib/warehouse/nakil';
import {validRange,within} from '../lib/warehouse/merge-mode';
test('nakil direction plans find alternate targets and quantity bounds include endpoints',()=>{
 const a=run([row('0F1-01',100),row('0F1-02',110),row('DZC-1-01',200)]);
 const data=snapshot(a,[addr('0F1-01')],new Date().toISOString());
 assert.ok(validSnapshot(data));
 assert.equal(mobilePlans(data,'rack')[0][1],'0F1-02');
 assert.equal(mobilePlans(data,'rack-to-pallet').length,2);
 assert.equal(mobilePlans(data,'pallet-to-rack').length,0);
 assert.equal(mobilePlans({...data,alternatives:undefined},'rack').length,0);
 const range={min:'',max:'100'};
 assert.deepEqual(data.plans.filter(p=>within(p[2],range)).map(p=>p[2]),[100]);
 assert.ok(within(100,{min:'100',max:''}));
 assert.ok(!validRange({min:'101',max:'100'}));
});
