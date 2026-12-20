import { neon } from '@neondatabase/serverless';
import { NextRequest, NextResponse } from 'next/server';
import { COOKIE, configured, SESSION_SECONDS, validSession } from './auth';
import { readLimitedJson, BodyTooLarge } from './request-body';
import { run, Problem } from './nakil-server';

const cookie = 'nakil_session';
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
export async function handle(req: NextRequest, admin: boolean) {
  try {
    if (
      req.headers.get('origin') !== new URL(req.url).origin ||
      !req.headers.get('content-type')?.startsWith('application/json')
    )
      return json({ error: 'Geçersiz istek.' }, 403);
    if (admin && !validSession(req.cookies.get(COOKIE)?.value))
      return json({ error: 'Yönetici girişi gerekli.' }, 401);
    if (!configured() || !process.env.DATABASE_URL)
      return json({ error: 'Ekip erişimi yapılandırılmadı.' }, 503);
    const data = await readLimitedJson(req, admin ? 4000000 : 8192);
    if (!data || typeof data !== 'object' || !('action' in data))
      return json({ error: 'Geçersiz işlem.' }, 400);
    const sql = neon(process.env.DATABASE_URL);
    const { session, ...result } = await run(
      (q, p) => sql.query(q, p),
      admin,
      req.cookies.get(cookie)?.value ?? '',
      data,
      req.headers.get('x-real-ip') ?? 'local',
    );
    const response = json(result);
    if (!admin && (session || data.action === 'logout'))
      response.cookies.set(cookie, String(session ?? ''), {
        httpOnly: true,
        sameSite: 'strict',
        secure: process.env.NODE_ENV === 'production',
        path: '/nakil',
        maxAge: session ? SESSION_SECONDS : 0,
      });
    return response;
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status);
    if (e instanceof BodyTooLarge)
      return json({ error: 'Veri boyutu sınırı aşıldı.' }, 413);
    if (e instanceof SyntaxError)
      return json({ error: 'Geçersiz istek.' }, 400);
    return json(
      {
        error:
          'Ekip veritabanına ulaşılamadı. Bağlantıyı ve tablo kurulumunu kontrol edin.',
      },
      503,
    );
  }
}
