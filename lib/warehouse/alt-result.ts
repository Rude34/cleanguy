import type {Item,Product} from './alt-sum';
export type {Product};
export type Decision={answer:'Evet';quantity?:number}|{answer:'Hayır'};
export const actions=['Karar bekliyor','Denkleştirilebilir','DEPO-HASARLI','KAYIP','Manuel Kontrol'] as const;
function destination(p:Item){
 const words=(' '+[p.name,p.zone,p.category].join(' ').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]+/g,' ')+' ');
 const hygiene=/ (pecete(?:si|ler|leri)?|(?:islak |kagit )?mendil(?:i|ler|leri)?|kagit havlu|tuvalet kagidi|hijyenik ped|hasta bezi|bebek bezi|yara bandi|gazli bez|steril gaz|bandaj|sargi bezi|tibbi maske|cerrahi maske|dezenfektan|medikal|saglik(?: urunleri| ve guzellik)?|saglikurunleri|agiz bakim|dis macunu|dis fircasi) /.test(words);
 const damage=hygiene||/ (sivi|sampuan|dus jeli|guzellik|kozmetik|kisisel bakim|yumusatici|toz deterjan|deterjan toz|parfum|kolonya|losyon|sac kremi)/.test(words);
 const lost=/ (elektronik|hirdavat|matkap|el alet|tornavida|pense |cekic |sarj (aleti|cihazi|kablosu)|usb|hdmi|kulaklik|bilgisayar|akilli telefon|cep telefonu|powerbank|tablet bilgisayar|televizyon|teknik ekipman)/.test(words);
 return damage===lost?'Manuel Kontrol':damage?'DEPO-HASARLI':'KAYIP';
}
export function evaluate(p:Product,decision?:Decision){
 const suggestions=new Map<string,number>();
 const add=(key:typeof actions[number],n:number)=>{
  if(n>0)suggestions.set(key,(suggestions.get(key)??0)+n);
 };
 add('Manuel Kontrol',p.virtual);
 const answer=p.ambiguous||!p.physical?undefined:decision?.answer;
 const amount=decision?.answer==='Evet'?decision.quantity??p.physical:0;
 const balance=answer==='Evet'&&Number.isSafeInteger(amount)&&amount>0&&amount<=p.physical?amount:0;
 const remaining=p.physical-balance;
 add('Denkleştirilebilir',balance);
 if(p.ambiguous)add('Manuel Kontrol',remaining);
 else if(answer==='Hayır')add(destination(p),remaining);
 else add('Karar bekliyor',remaining);
 return {...p,answer,balance,remaining,suggestions,
  summary:[...suggestions].map(([k,n])=>k+' · '+n).join(' / ')};
}
export function altSheets(rows:ReturnType<typeof evaluate>[]){
 return [
  {name:'Alt-Kat-Sum',rows:rows.map(p=>({
   SKU:p.sku,'Ürün Açıklaması':p.name,Barkod:p.barcode,Zone:p.zone,Durum:p.status,Kategori:p.category,
   'Fiziksel Stok':p.physical,'Sanal Stok':p.virtual,'Alt-Kat-Sum Adedi':p.physical+p.virtual,
   'Denkleştirme oluyor mu?':p.answer??'','Denkleştirilebilir':p.balance,'Kalan fiziksel':p.remaining,'Önerilen İşlem':p.summary
  }))},
  {name:'ZLX adresleri',rows:rows.flatMap(p=>p.addresses.map(d=>({
   SKU:p.sku,'Kardeş Adres':d.address,'Sistemsel Stok':d.stock
  })))}
 ];
}
