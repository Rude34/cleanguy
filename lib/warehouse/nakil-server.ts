import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { SESSION_SECONDS } from './auth';
import { validSnapshot, type Snapshot } from './nakil';

export type Query = (
  sql: string,
  params?: unknown[],
) => Promise<Record<string, unknown>[]>;
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
const random = () => randomBytes(32).toString('hex');
const field = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';
const denied = () => new Problem('Oturum sona erdi. Tekrar giriş yapın.', 401);

export async function run(
  db: Query,
  admin: boolean,
  token: string,
  input: Record<string, unknown>,
  ip: string,
) {
  const { action } = input;
  const username = field(input.username).toLowerCase();
  const password = typeof input.password === 'string' ? input.password : '';
  const name = field(input.name);
  const id = field(input.id);
  let author = null;
  if (!admin) {
    if (action === 'login') {
      if (
        !/^[a-z0-9._-]{3,40}$/.test(username) ||
        !password ||
        password.length > 128
      )
        throw new Problem('Kullanıcı adı veya şifre hatalı.');
      const key = digest(ip);
      await db('DELETE FROM nakil_attempts WHERE until_at<=now()');
      const [attempt] = await db(
        "INSERT INTO nakil_attempts VALUES ($1,1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET attempts=nakil_attempts.attempts+1 RETURNING attempts",
        [key],
      );
      if (Number(attempt.attempts) > 30)
        throw new Problem(
          'Çok fazla deneme. 15 dakika sonra tekrar deneyin.',
          429,
        );
      const [member] = await db(
        'SELECT password_hash FROM nakil_members WHERE username=$1 AND active',
        [username],
      );
      const [salt, hash] = String(
        member?.password_hash ?? random() + ':' + random() + random(),
      ).split(':');
      const derived = await derive(password, salt);
      if (!timingSafeEqual(derived, Buffer.from(hash, 'hex')) || !member)
        throw new Problem('Kullanıcı adı veya şifre hatalı.', 401);
      const session = random();
      const [user] = await db(
        "UPDATE nakil_members SET session_hash=$1,expires_at=now()+$2*interval '1 second' WHERE username=$3 AND password_hash=$4 AND active RETURNING name",
        [digest(session), SESSION_SECONDS, username, member.password_hash],
      );
      if (!user) throw denied();
      await db(
        'UPDATE nakil_attempts SET attempts=greatest(0,attempts-1) WHERE key=$1',
        [key],
      );
      return { session, name: user.name };
    }
    if (action === 'logout') {
      await db(
        'UPDATE nakil_members SET session_hash=NULL,expires_at=NULL WHERE session_hash=$1',
        [digest(token)],
      );
      return {};
    }
    if (!token) throw denied();
    const [user] = await db(
      'SELECT id,name FROM nakil_members WHERE active AND session_hash=$1 AND expires_at>now()',
      [digest(token)],
    );
    if (!user) throw denied();
    author = user.id;
    if (action === 'me') return { name: user.name };
    if (action === 'stock') {
      const [row] = await db(
        'SELECT data,published_at AS published FROM nakil_snapshot',
      );
      return row ?? {};
    }
  } else {
    if (action === 'publish') {
      const data = input.data as Snapshot;
      if (!validSnapshot(data)) throw new Problem('Rapor verisi geçersiz.');
      await db(
        'INSERT INTO nakil_snapshot(data) VALUES ($1::jsonb) ON CONFLICT(singleton) DO UPDATE SET data=excluded.data,published_at=now()',
        [JSON.stringify(data)],
      );
      return {};
    }
    if (
      ['members', 'create', 'reset', 'toggle'].includes(String(action)) &&
      typeof action === 'string'
    ) {
      if (action === 'create' || action === 'reset') {
        if (password.trim().length < 12 || password.length > 128)
          throw new Problem('Şifre 12–128 karakter olmalı.');
        const salt = random();
        const hash =
          salt + ':' + (await derive(password, salt)).toString('hex');
        if (action === 'create') {
          if (
            !name ||
            name.length > 64 ||
            !/^[a-z0-9._-]{3,40}$/.test(username)
          )
            throw new Problem('Adı ve kullanıcı adını kontrol edin.');
          const rows = await db(
            'INSERT INTO nakil_members(username,name,password_hash) VALUES ($1,$2,$3) ON CONFLICT(username) DO NOTHING RETURNING id',
            [username, name, hash],
          );
          if (!rows.length) throw new Problem('Kullanıcı adı kullanımda.');
        } else
          await db(
            'UPDATE nakil_members SET password_hash=$1,session_hash=NULL,expires_at=NULL WHERE id=$2',
            [hash, id],
          );
      }
      if (action === 'toggle')
        await db(
          'UPDATE nakil_members SET active=NOT active,session_hash=NULL,expires_at=NULL WHERE id=$1',
          [id],
        );
      return {
        members: await db(
          'SELECT id,name,username,active FROM nakil_members ORDER BY name',
        ),
      };
    }
  }
  if (action === 'unread') {
    const [row] = await db(
      `SELECT count(*)::int AS unread FROM nakil_direct d
      LEFT JOIN nakil_members m ON m.id=d.sender
      WHERE d.recipient IS NOT DISTINCT FROM $1::uuid AND d.unread AND (d.sender IS NULL OR m.active)`,
      [author],
    );
    return { unread: Number(row.unread) };
  }
  if (action === 'read') {
    const ids = input.ids;
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > 50 ||
      !ids.every((v) => typeof v === 'string' && /^[0-9]{1,19}$/.test(v))
    )
      throw new Problem('Geçersiz mesaj listesi.');
    await db(
      `UPDATE nakil_direct SET unread=false WHERE recipient IS NOT DISTINCT FROM $1::uuid
      AND unread AND id=ANY($2::bigint[])`,
      [author, ids],
    );
    return {};
  }
  if (action === 'direct') {
    const contacts = await db(
      `WITH peers AS (
      SELECT id,name||' (@'||username||')' AS name FROM nakil_members WHERE active AND id IS DISTINCT FROM $1::uuid
      UNION ALL SELECT NULL::uuid,'Depo sorumlusu' WHERE $1::uuid IS NOT NULL
    ), activity AS (
      SELECT CASE WHEN sender IS NOT DISTINCT FROM $1 THEN recipient ELSE sender END AS peer,max(id) AS last_id,count(*) FILTER (WHERE recipient IS NOT DISTINCT FROM $1 AND (to_jsonb(d)->>'unread')::boolean)::int AS unread
      FROM nakil_direct d WHERE sender IS NOT DISTINCT FROM $1 OR recipient IS NOT DISTINCT FROM $1 GROUP BY 1
    )
    SELECT coalesce(p.id::text,'manager') AS id,p.name,last_msg.created_at AS latest,coalesce(a.unread,0) AS unread,
    (CASE WHEN last_msg.sender IS NOT DISTINCT FROM $1 THEN 'Sen · ' ELSE '' END)||left(last_msg.body,100) AS preview FROM peers p
    LEFT JOIN activity a ON a.peer IS NOT DISTINCT FROM p.id LEFT JOIN nakil_direct last_msg ON last_msg.id=a.last_id ORDER BY a.last_id DESC NULLS LAST,p.name`,
      [author],
    );
    if (!input.peer && input.body === undefined && !id) return { contacts };
    if (!contacts.some((p) => p.id === input.peer))
      throw new Problem('Geçerli bir alıcı seçin.', 403);
    const peer = input.peer === 'manager' ? null : input.peer;
    if (input.body !== undefined) {
      const body = field(input.body);
      if (!body || body.length > 1500)
        throw new Problem('1–1500 karakter girin.');
      await db(
        'INSERT INTO nakil_direct(sender,recipient,body) VALUES ($1,$2,$3)',
        [author, peer, body],
      );
    }
    if (id)
      await db(
        'DELETE FROM nakil_direct WHERE sender IS NOT DISTINCT FROM $1 AND recipient IS NOT DISTINCT FROM $2 AND id=$3',
        [author, peer, id],
      );
    const entries = await db(
      `SELECT d.id::text AS id,d.body,d.created_at,coalesce(m.name,'Depo sorumlusu') AS name,
      (to_jsonb(d)->>'unread')::boolean AS unread,d.sender IS NULL AS manager,d.sender IS NOT DISTINCT FROM $1::uuid AS mine
      FROM nakil_direct d LEFT JOIN nakil_members m ON m.id=d.sender
      WHERE ((d.sender IS NOT DISTINCT FROM $1 AND d.recipient IS NOT DISTINCT FROM $2::uuid)
      OR (d.sender IS NOT DISTINCT FROM $2 AND d.recipient IS NOT DISTINCT FROM $1))
      AND ($3::bigint IS NULL OR d.id<$3)
      ORDER BY d.id DESC LIMIT 51`,
      [author, peer, input.before ?? null],
    );
    return {
      contacts,
      entries: entries.slice(0, 50),
      more: entries.length > 50,
    };
  }
  const personal = action === 'notes' && !admin;
  if (action !== 'forum' && !personal)
    throw new Problem('Bu işlem için yetkiniz yok.', 403);
  if (input.body !== undefined) {
    const body = field(input.body);
    if (!body || body.length > 1500)
      throw new Problem('1–1500 karakter girin.');
    await db(
      'INSERT INTO nakil_entries(author,private,body) VALUES ($1,$2,$3)',
      [author, personal, body],
    );
  }
  if (id)
    await db(
      'DELETE FROM nakil_entries WHERE private=$3 AND author IS NOT DISTINCT FROM $1 AND id=$2',
      [author, id, personal],
    );
  const entries = await db(
    `SELECT e.id::text AS id,e.body,e.created_at,coalesce(m.name,'Depo sorumlusu') AS name,e.author IS NULL AS manager,e.author IS NOT DISTINCT FROM $2::uuid AS mine
 FROM nakil_entries e LEFT JOIN nakil_members m ON m.id=e.author
 WHERE e.private=$1 AND (NOT e.private OR e.author=$2) AND ($3::bigint IS NULL OR e.id<$3)
 ORDER BY e.id DESC LIMIT 51`,
    [personal, author, input.before ?? null],
  );
  return { entries: entries.slice(0, 50), more: entries.length > 50 };
}
