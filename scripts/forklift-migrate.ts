import {loadEnvConfig} from '@next/env';
import {readFileSync} from 'node:fs';
loadEnvConfig(process.cwd());
async function main(){const {pool,seed}=await import('../lib/forklift/store');const db=pool();try{await db.query(readFileSync('db/migrations/001_forklift.sql','utf8'));const created=await seed();console.log(created?'Forklift migration ve başlangıç kayıtları hazır.':'Migration hazır. Mevcut başlangıç kayıtları korundu.');}finally{await db.end();}}
main().catch(()=>{console.error('Migration tamamlanamadı. DATABASE_URL, bağlantı ve migration yetkisini kontrol edin.');process.exitCode=1;});
