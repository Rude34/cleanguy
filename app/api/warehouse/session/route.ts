import {BodyTooLarge,readLimitedJson} from '../../../../lib/warehouse/request-body';
import { NextResponse } from 'next/server';
import { configured, COOKIE, SESSION_SECONDS, issueSession, passwordMatches } from '../../../../lib/warehouse/auth';
export const runtime='nodejs';
const cookieOptions={
  httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/warehouse-management'
} as const;
const attempts=new Map<string,{count:number;until:number}>();
export async function POST(request:Request) {
  if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Geçersiz istek kaynağı.'},{status:403});
  if(!configured())return NextResponse.json({error:'Depo erişimi yapılandırılmadı.'},{status:503});
  const ip=request.headers.get('x-real-ip')??'local';
  const now=Date.now();for(const [key,a] of attempts)if(a.until<now)attempts.delete(key);
  const attempt=attempts.get(ip)??{count:0,until:now+15*60*1000};
  if(attempt.count>=10)return NextResponse.json({error:'Çok fazla deneme. 15 dakika sonra tekrar deneyin.'},{status:429});
  if(attempts.size>10000)return NextResponse.json({error:'Lütfen daha sonra deneyin.'},{status:429});
  attempt.count++;attempts.set(ip,attempt);
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return new NextResponse(null,{status:415});
  let password:unknown;try{const body=await readLimitedJson(request);password=body&&typeof body==='object'?'password' in body?body.password:undefined:undefined;}catch(e){return new NextResponse(null,{status:e instanceof BodyTooLarge?413:400});}
  if(typeof password!=='string'||password.length>256||!passwordMatches(password))return NextResponse.json({error:'Erişim şifresi hatalı.'},{status:401});
  attempts.delete(ip);
  const response=NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  response.cookies.set(COOKIE,issueSession(),{...cookieOptions,maxAge:SESSION_SECONDS});
  return response;
}
export async function DELETE(request:Request) {
  if(request.headers.get('origin')!==new URL(request.url).origin)return new NextResponse(null,{status:403});
  const response=NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  response.cookies.set(COOKIE,'',{...cookieOptions,maxAge:0});
  return response;
}
