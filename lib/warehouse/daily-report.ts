import {canonicalAddress,transferKind} from './team-report';
import {shiftOf} from './shifts';
import type {Transfer} from './transfers';

export const dailyLabels={
 DT00:'Yeni giren ürünler',
 DTOPS:'İptal olup tekrar nakillenen ürünler',
 DTARZ:'İadeden gelen ürünler'
};
const prefixes=Object.keys(dailyLabels) as (keyof typeof dailyLabels)[];
export const dailyDate=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('tr-TR',{dateStyle:'long',timeZone:'Europe/Istanbul'});
export const fmt=(n:number)=>n.toLocaleString('tr-TR');

export function summarizeDaily(items:Transfer[],date:string,shift:string,addresses:ReadonlySet<string>){
 const groups=prefixes.map(prefix=>({prefix,label:dailyLabels[prefix],quantity:0,skus:new Set<string>()}));
 const internal={prefix:'',label:'Depo içi yapılan transfer',quantity:0,skus:new Set<string>()};
 const skus=new Set<string>();
 const movements=[];
 let total=0;
 for(const r of items){
  if(r.date!==date||(shift&&shiftOf(r.time)!==shift)||!r.quantity)continue;
  const source=canonicalAddress(r.source);
  if(source===canonicalAddress(r.target))continue;
  const group=groups.find(g=>source.startsWith(g.prefix))??(transferKind(r,addresses)==='internal'?internal:null);
  if(!group)continue;
  group.quantity+=r.quantity;
  group.skus.add(r.sku);
  skus.add(r.sku);
  total+=r.quantity;
  movements.push({time:r.time,sku:r.sku,product:r.product,source:r.source,target:r.target,quantity:r.quantity,category:group.label});
 }
 return {total,skuCount:skus.size,groups:[...groups,internal].map(g=>({label:g.label,prefix:g.prefix,quantity:g.quantity,skuCount:g.skus.size})),movements};
}
export function dailyDocument(summary:ReturnType<typeof summarizeDaily>,date:string,shift:string,notes:string){
 const tasks=notes.split(/\r?\n/).map(s=>s.trim().replace(/^[-•]\s+/,'')).filter(Boolean);
 const period=shift?shift+' vardiyası':'Tüm gün';
 const heading='Nakil Günlük Rapor';
 const subtitle=dailyDate(date)+' · '+period;
 const lines=summary.groups.map(g=>({label:g.prefix?g.label+' ('+g.prefix+')':g.label,value:fmt(g.quantity)+' adet'}));
 const total='Toplam '+fmt(summary.total)+' adet · '+fmt(summary.skuCount)+' farklı SKU';
 const text=['Hepsiburada | Düzce Depo',heading,subtitle,'',...lines.map(l=>l.label+' — '+l.value),total,
  ...(tasks.length?['','Yapılan işler',...tasks.map(t=>'• '+t)]:[])].join('\n');
 return {heading,subtitle,lines,total,tasks,text};
}

export function drawDaily(canvas:HTMLCanvasElement,doc:ReturnType<typeof dailyDocument>){
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Görsel oluşturulamadı.');
 const font='22px Arial, sans-serif';
 ctx.font=font;
 const tasks=doc.tasks.map(task=>{
  const lines:string[]=[];
  let line='';
  for(const word of task.split(/\s+/)){
   if(line&&ctx.measureText(line+' '+word).width>796){lines.push(line);line='';}
   if(line)line+=' ';
   for(const char of word){
    if(ctx.measureText(line+char).width>796){lines.push(line);line='';}
    line+=char;
   }
  }
  lines.push(line);
  return lines;
 });
 const totalY=197+51*doc.lines.length;
 const height=totalY+84+(tasks.length?64:0)+tasks.reduce((sum,t)=>sum+20+31*t.length,0);
 const scale=Math.min(2,8000/height);
 canvas.width=Math.ceil(900*scale);canvas.height=Math.ceil(height*scale);
 ctx.scale(scale,scale);
 const navy='#183756',ink='#182a40',orange='#ff6000';
 function box(x:number,y:number,w:number,h:number,color:string){ctx!.fillStyle=color;ctx!.fillRect(x,y,w,h);}
 function label(s:string,x:number,y:number,color=ink,style=font,right=false){
  ctx!.font=style;ctx!.textAlign=right?'right':'left';ctx!.fillStyle=color;ctx!.fillText(s,x,y);
 }
 box(0,0,900,height,'white');
 label('hepsiburada',32,47,orange,'bold 30px Arial');
 box(227,24,1,27,'#c9cfd6');label('Düzce Depo',245,46);
 box(32,78,6,39,orange);label(doc.heading,54,110,ink,'bold 36px Arial');
 label(doc.subtitle,868,108,navy,'20px Arial',true);
 box(32,145,836,52,navy);label('Transfer özeti',52,179,'white','bold 23px Arial');
 doc.lines.forEach((l,i)=>{
  const y=197+51*i;
  box(32,y,836,51,i%2?'#f4f7fa':'white');
  label(l.label,52,y+33);label(l.value,848,y+33,ink,'bold 22px Arial',true);
 });
 box(32,totalY,836,54,'#fff1e7');label(doc.total,52,totalY+35,'#983c00','bold 23px Arial');
 let y=totalY+72;
 if(tasks.length){
  box(32,y,836,52,navy);label('Yapılan işler',52,y+34,'white','bold 23px Arial');y+=52;
  for(const lines of tasks){
   label('•',49,y+32,orange);
   for(const l of lines){label(l,70,y+32);y+=31;}
   y+=20;box(32,y,836,1,'#dce2e7');
  }
 }
}
