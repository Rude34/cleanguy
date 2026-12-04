import type {ScheduleDocument} from './report';
export async function renderSchedule(doc:ScheduleDocument):Promise<Blob>{
 await document.fonts.ready;const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d');if(!ctx)throw Error('Tarayıcı görsel oluşturmayı desteklemiyor.');
 const width=900,pad=26,inner=width-pad*2,line=25;ctx.font='17px Arial';
 function wrap(text:string,max:number){const lines:string[]=[];for(const paragraph of text.split('\n')){let current='';for(const raw of paragraph.split(' ')){let word=raw;while(ctx!.measureText(word).width>max){if(current){lines.push(current);current='';}let cut=1;while(cut<word.length&&ctx!.measureText(word.slice(0,cut+1)).width<=max)cut++;lines.push(word.slice(0,cut));word=word.slice(cut);}if(ctx!.measureText(current+' '+word).width>max&&current){lines.push(current);current=word;}else current=current?current+' '+word:word;}lines.push(current);}return lines;}
 const blocks=doc.sections.map(section=>{const col=inner/section.columns.length;const rows=Array.from({length:Math.max(...section.cells.map(c=>c.length))},(_,i)=>section.cells.map(c=>wrap(c[i]??'',col-24)));const cells=section.columns.map((_,c)=>rows.flatMap(row=>{const lines=[...row[c]];while(lines.length<Math.max(...row.map(v=>v.length)))lines.push('');return lines;}));const header=section.columns.map(text=>wrap(text,col-24));const headerHeight=Math.max(...header.map(c=>c.length))*line+18;const bodyHeight=Math.max(...cells.map(c=>c.length))*line+24;return {section,col,cells,header,headerHeight,bodyHeight};});
 const notes=wrap(doc.note,inner-28);const height=130+blocks.reduce((n,b)=>n+42+b.headerHeight+b.bodyHeight+20,0)+54+notes.length*line;
 canvas.width=width*2;canvas.height=height*2;ctx.scale(2,2);ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.textBaseline='top';
 const draw=(text:string,x:number,y:number,size=17,color='#17202c')=>{ctx.font=`${size}px Arial`;ctx.fillStyle=color;ctx.fillText(text,x,y);};
 draw(doc.title,pad,24,25);draw(doc.subtitle,pad,65,16);let y=110;
 for(const b of blocks){ctx.fillStyle='#eceef1';ctx.fillRect(pad,y,inner,38);draw(b.section.title,pad+12,y+10,16);y+=38;
 for(let c=0;c<b.section.columns.length;c++){const x=pad+c*b.col;ctx.fillStyle='#182d4d';ctx.fillRect(x,y,b.col,b.headerHeight);b.header[c].forEach((t,i)=>draw(t,x+12,y+9+i*line,16,'#fff'));ctx.strokeStyle='#283444';ctx.lineWidth=1;ctx.strokeRect(x,y,b.col,b.headerHeight+b.bodyHeight);b.cells[c].forEach((t,i)=>draw(t,x+12,y+b.headerHeight+12+i*line));}y+=b.headerHeight+b.bodyHeight+24;}
 ctx.fillStyle='#fff6ce';ctx.fillRect(pad,y,inner,42+notes.length*line);draw('NOT',pad+12,y+10,16);notes.forEach((t,i)=>draw(t,pad+12,y+36+i*line,16));
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG oluşturulamadı.')),'image/png'));
}
