import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
export const COOKIE='warehouse_session';
export function configured() {return (process.env.WAREHOUSE_ACCESS_PASSWORD?.length??0)>=12&&(process.env.WAREHOUSE_SESSION_SECRET?.length??0)>=32;}
const sign=(text:string)=>createHmac('sha256',process.env.WAREHOUSE_SESSION_SECRET!).update(text).digest('hex');
export function passwordMatches(password:string) {
  if(!configured())return false;
  return timingSafeEqual(createHash('sha256').update(password).digest(),createHash('sha256').update(process.env.WAREHOUSE_ACCESS_PASSWORD!).digest());
}
export function issueSession(now=Date.now()) {const value=String(now+8*60*60*1000);return `${value}.${sign(value)}`;}
export function validSession(token:string|undefined,now=Date.now()) {
  if(!configured()||!token)return false;
  const [expiry,signature,...extra]=token.split('.');
  if(extra.length||!/^\d+$/.test(expiry)||!signature||!/^[a-f0-9]{64}$/.test(signature))return false;
  const time=Number(expiry);if(time<=now||time>now+8*60*60*1000)return false;
  return timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(expiry),'hex'));
}
