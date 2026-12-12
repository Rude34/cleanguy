export function reportFileError(files:ReadonlyArray<{name:string;size:number}>):string|null{
 if(!files.length||files.length>4)return 'Birlikte en fazla 4 rapor seçebilirsiniz (ZLX, Alt-Kat-Sum, DT ve transfer).';
 for(const file of files){
 if(!/\.(xlsx|xls|csv)$/i.test(file.name))return `${file.name}: Excel veya CSV dosyası seçin.`;
 if(file.size===0)return `${file.name}: Seçtiğin dosya boş.`;
 if(file.size>100*1024*1024)return `${file.name}: Dosya en fazla 100 MB olabilir.`;
 }
 return null;
}

export function appendReportFiles<T extends {name:string;size:number;lastModified:number}>(current:T[],incoming:T[]):T[]{
 const next=[...current];
 for(const file of incoming)if(!next.some(p=>p.name===file.name&&p.size===file.size&&p.lastModified===file.lastModified))next.push(file);
 const issue=reportFileError(next);if(issue)throw Error(issue);
 return next;
}
