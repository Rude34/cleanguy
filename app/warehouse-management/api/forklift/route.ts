import {sameOrigin} from '../../../../lib/forklift/http';
import {cookies} from 'next/headers';
import {createHash} from 'node:crypto';
import {COOKIE,validSession} from '../../../../lib/warehouse/auth';
import {BodyTooLarge,readLimitedJson} from '../../../../lib/warehouse/request-body';
import {load,mutate,VersionConflict} from '../../../../lib/forklift/store';
import {applyCommand,type Command} from '../../../../lib/forklift/commands';
export const runtime='nodejs';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function auth(){const token=(await cookies()).get(COOKIE)?.value;return token&&validSession(token)?token:null;}
export async function GET(){if(!await auth())return json({error:'Oturum gerekli.'},401);if(!process.env.DATABASE_URL)return json({error:'DATABASE_URL tanımlı değil. Neon bağlantısını ekleyip forklift migration işlemini çalıştırın.'},503);try{return json(await load(false));}catch{return json({error:'Veritabanı okunamadı. Bağlantıyı ve forklift migration işlemini kontrol edin.'},503);}}
export async function POST(request:Request){const token=await auth();if(!token)return json({error:'Oturum gerekli.'},401);if(!sameOrigin(request))return json({error:'Geçersiz istek kaynağı.'},403);if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'JSON gerekli.'},415);
 try{const body=await readLimitedJson(request,100000) as {command:Command;revision:number;preview?:boolean};if(!body||!Number.isInteger(body.revision))return json({error:'Geçersiz kayıt sürümü.'},400);
 const current=await load(false);if(current.state.revision!==body.revision)return json({error:'Kayıtlar değişti. Yenileyip tekrar kaydedin.'},409);
 let preview;try{preview=applyCommand(current.state,body.command);}catch(e){return json({error:e instanceof Error?e.message:'Geçersiz işlem.'},422);}
 if(body.preview)return json(preview);
 return json(await mutate(body.command,body.revision,'depo-oturumu:'+createHash('sha256').update(token).digest('hex').slice(0,12)));
 }catch(e){if(e instanceof VersionConflict)return json({error:e.message},409);if(e instanceof BodyTooLarge)return json({error:'İstek çok büyük.'},413);if(e instanceof SyntaxError)return json({error:'Geçersiz JSON.'},400);console.error('[forklift] İşlem tamamlanamadı.');return json({error:'Kayıt tamamlanamadı. Veritabanını kontrol edin ve yenileyin.'},503);}
}
