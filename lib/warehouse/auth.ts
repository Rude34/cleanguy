import { createHmac, timingSafeEqual, createHash } from 'node:crypto';

export const COOKIE='warehouse_session';
export const SESSION_SECONDS=8*60*60;

function credentials(){
  const password=process.env.WAREHOUSE_ACCESS_PASSWORD;
  const secret=process.env.WAREHOUSE_SESSION_SECRET;
  if(!password || password.trim().length<12 || password.length>256 ||
     !secret || secret.trim().length<32 || password===secret)return null;
  return {password,secret};
}
export function configured(){return credentials()!==null;}

const digest=(text:string)=>createHash('sha256').update(text).digest();
export function passwordMatches(password:string){
  const config=credentials();
  return !!config && timingSafeEqual(digest(password),digest(config.password));
}

// A change to either credential invalidates all earlier sessions.
function sign(expiry:string,config:{password:string;secret:string}){
  return createHmac('sha256',config.secret)
    .update('warehouse-session-v2:').update(digest(config.password)).update(expiry).digest();
}
export function issueSession(now=Date.now()){
  const config=credentials();
  if(!config)throw new Error('Depo erişimi yapılandırılmadı.');
  const expiry=String(now+SESSION_SECONDS*1000);
  return expiry+'.'+sign(expiry,config).toString('hex');
}
export function validSession(token:string|undefined,now=Date.now()){
  const config=credentials();
  if(!config||!token)return false;
  const match=/^([1-9]\d{0,15})\.([a-f0-9]{64})$/.exec(token);
  if(!match)return false;
  const expiry=Number(match[1]);
  if(!Number.isSafeInteger(expiry)||expiry<=now||expiry>now+SESSION_SECONDS*1000)return false;
  return timingSafeEqual(Buffer.from(match[2],'hex'),sign(match[1],config));
}
