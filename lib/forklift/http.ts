// The public Host header is preserved by Next/Vercel while request.url may use an internal hostname.
export function sameOrigin(request:Request){
 const origin=request.headers.get('origin');if(!origin)return false;
 try{const url=new URL(origin);const protocol=request.headers.get('x-forwarded-proto')?.split(',')[0].trim()||new URL(request.url).protocol.replace(':','');
 return ['http','https'].includes(protocol)&&url.origin===origin&&url.protocol===protocol+':'&&url.host===(request.headers.get('host')??new URL(request.url).host);
 }catch{return false;}
}
