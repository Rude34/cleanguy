import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { run, type Query } from '../lib/warehouse/nakil-server';
import { validSnapshot, matches, type Result } from '../lib/warehouse/nakil';

const data = {
  loaded: new Date().toISOString(),
  addresses: [
    ['0F1-10', 2],
    ['UR1-01', 0],
  ],
  plans: [['0F1-10', 'DZC-1-20', 2, 12, 'SKU', 'Ürün']],
};
test('nakil: kat ve lokasyon birlikte uygulanır', () => {
  assert.ok(matches('0F1-10', 'KAT0', '0F1'));
  assert.ok(!matches('0F1-10', 'Zemin', '0F1'));
  assert.ok(matches('UR1-10', 'Zemin', 'UR1'));
  assert.ok(!matches('DZC-11-10', 'Zemin', 'DZC-1'));
});
test('nakil: yetki, kişisel notlar, ortak mesajlar, stok ve oturum iptali', async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const migration = readFileSync('migrations/nakil.sql', 'utf8');
  await pg.exec(migration);
  await pg.exec(migration);
  const completionSql = readFileSync(
    'migrations/nakil-completions.sql',
    'utf8',
  );
  await pg.exec(completionSql);
  await pg.exec(completionSql);
  const directSql = readFileSync('migrations/nakil-direct.sql', 'utf8');
  await pg.exec(directSql);
  await pg.exec(directSql);
  const db: Query = async (q, p) =>
    (await pg.query<Record<string, unknown>>(q, p)).rows;
  const call = (token: string, action: string, fields = {}) =>
    run(
      db,
      token === 'admin',
      token,
      { action, ...fields },
      'local',
    ) as Promise<Result & { session: string }>;
  const password = randomUUID();
  await assert.rejects(call('', 'stock'), { status: 401 });
  await assert.rejects(call('admin', 'notes'), { status: 403 });
  const { members } = await call('admin', 'create', {
    name: 'Ali',
    username: 'ali',
    password,
  });
  const id = members![0].id;
  await call('admin', 'create', { name: 'Ece', username: 'ece', password });
  await assert.rejects(
    call('', 'login', { username: 'ali', password: randomUUID() }),
    { status: 401 },
  );
  const { session: a } = await call('', 'login', { username: 'ali', password });
  const { session: b } = await call('', 'login', { username: 'ece', password });
  await assert.rejects(call(a, 'members'), { status: 403 });
  await assert.rejects(call(a, 'publish', { data }), { status: 403 });
  await call('admin', 'publish', { data });
  const report = (await call(b, 'stock')).data!;
  assert.ok(validSnapshot(report));
  assert.deepEqual(report, data);
  const task = {
    report: data.loaded,
    source: '0F1-10',
    target: 'DZC-1-20',
    sku: 'SKU',
    quantity: 2,
  };
  await assert.rejects(call('', 'complete', task), { status: 401 });
  await assert.rejects(call(b, 'complete', { ...task, target: 'Unknown' }), {
    status: 409,
  });
  const first = await call(a, 'complete', task);
  assert.equal(first.completions![0].mine, true);
  assert.ok(first.revision);
  assert.equal(
    (await call(a, 'progress', { ...task, revision: first.revision }))
      .completions,
    null,
  );
  const listing = await call(b, 'plans');
  assert.deepEqual(listing.data, data);
  const other = listing.completions!;
  assert.equal(other[0].name, 'Ali');
  assert.equal(other[0].mine, false);
  await assert.rejects(call(b, 'undo', task), { status: 403 });
  await assert.rejects(call(b, 'complete', task), { status: 409 });
  const alternatives = { rack: [['0F1-10', '0F1-11', 2, 5, 'SKU', 'Ürün']] };
  await call('admin', 'publish', { data: { ...data, alternatives } });
  const alternate = { ...task, target: '0F1-11' };
  await assert.rejects(call(b, 'complete', alternate), { status: 409 });
  assert.deepEqual((await call(a, 'undo', task)).completions, []);
  assert.equal(
    (await call(b, 'complete', alternate)).completions![0].target,
    alternate.target,
  );
  const loaded = new Date(Date.parse(data.loaded) + 1000).toISOString();
  await call('admin', 'publish', { data: { ...data, loaded } });
  assert.deepEqual((await call(b, 'plans')).completions, []);
  await assert.rejects(call(a, 'progress', task), { status: 409 });
  await assert.rejects(call(a, 'complete', task), { status: 409 });
  assert.deepEqual(
    (await call(a, 'progress', { report: loaded })).completions,
    [],
  );

  const { entries } = await call(a, 'notes', { body: 'kişisel' });
  assert.deepEqual(
    (await call(b, 'notes', { id: entries![0].id })).entries,
    [],
  );
  assert.equal((await call(a, 'notes')).entries?.length, 1);
  await call('admin', 'forum', { body: 'Duyuru' });
  await call(a, 'forum', { body: 'Tamam' });
  assert.deepEqual(
    (await call(b, 'forum')).entries?.map((e) => e.body),
    ['Tamam', 'Duyuru'],
  );
  const forum = (await call(a, 'forum')).entries!;
  assert.equal(forum[0].mine, true);
  assert.equal(forum[1].mine, false);
  assert.equal(
    (await call(b, 'forum', { id: forum[0].id })).entries?.length,
    2,
  );
  assert.equal(
    (await call(a, 'forum', { id: forum[0].id })).entries?.length,
    1,
  );
  assert.equal(
    (await call('admin', 'forum', { id: forum[1].id })).entries?.length,
    0,
  );
  assert.equal((await call(a, 'notes')).entries?.length, 1);
  const peer = (await call(a, 'direct')).contacts!.find(
    (c) => c.id !== 'manager',
  )!.id;
  const dm = (await call(a, 'direct', { peer, body: 'Özel' })).entries![0];
  assert.equal(dm.mine, true);
  assert.equal((await call(b, 'unread')).unread, 1);
  assert.equal((await call(a, 'unread')).unread, 0);
  const chat = (await call(b, 'direct')).contacts!.find((p) => p.id === id)!;
  assert.equal(chat.unread, 1);
  assert.equal(chat.preview, 'Özel');
  await call(a, 'read', { ids: [dm.id] });
  await call('admin', 'read', { ids: [dm.id] });
  await pg.exec(directSql);
  assert.equal((await call(b, 'unread')).unread, 1);
  await call(b, 'read', { ids: [dm.id] });
  assert.equal((await call(b, 'unread')).unread, 0);
  const next = (await call(a, 'direct', { peer, body: 'Yeni' })).entries![0];
  assert.equal((await call(b, 'unread')).unread, 1);
  await call(a, 'direct', { peer, id: next.id });
  assert.equal((await call(b, 'unread')).unread, 0);
  assert.equal(
    (await call(b, 'direct', { peer: id, id: dm.id })).entries![0].mine,
    false,
  );
  assert.equal((await call('admin', 'direct', { peer })).entries?.length, 0);
  assert.equal((await call(a, 'forum')).entries?.length, 0);
  await call('admin', 'create', { name: 'Can', username: 'can', password });
  const { session: c } = await call('', 'login', { username: 'can', password });
  assert.equal(
    (await call(c, 'direct', { peer, id: dm.id })).entries?.length,
    0,
  );
  assert.equal((await call(a, 'direct', { peer })).entries?.length, 1);
  await assert.rejects(call(a, 'direct', { peer: id, body: 'self' }), {
    status: 403,
  });
  await assert.rejects(call(a, 'direct', { body: 'missing' }), { status: 403 });
  await call(a, 'direct', { peer, id: dm.id });
  assert.equal((await call(b, 'direct', { peer: id })).entries?.length, 0);
  await call(a, 'direct', { peer: 'manager', body: 'Sorumluya' });
  assert.equal((await call('admin', 'unread')).unread, 1);
  const incoming = (await call('admin', 'direct', { peer: id })).entries![0];
  await call('admin', 'read', { ids: [incoming.id] });
  assert.equal((await call('admin', 'unread')).unread, 0);
  const answer = (await call('admin', 'direct', { peer: id, body: 'Cevap' }))
    .entries!;
  assert.deepEqual(
    answer.map((e) => e.body),
    ['Cevap', 'Sorumluya'],
  );
  assert.equal(
    (await call(b, 'direct', { peer: 'manager' })).entries?.length,
    0,
  );
  assert.equal(
    (await call('admin', 'direct', { peer: id, id: answer[0].id })).entries
      ?.length,
    1,
  );
  await call('admin', 'reset', { id, password: randomUUID() });
  await assert.rejects(call(a, 'notes'), { status: 401 });
  await assert.rejects(call('', 'login', { username: 'ali', password }), {
    status: 401,
  });
  await call('admin', 'toggle', {
    id: (await call('admin', 'members')).members!.find(
      (m) => m.username === 'ece',
    )!.id,
  });
  await assert.rejects(call(b, 'forum'), { status: 401 });
});
