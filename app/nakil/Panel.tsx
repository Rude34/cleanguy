'use client';
import { useState, useEffect, type FormEvent } from 'react';
import {
  ChevronRight,
  ArrowLeft,
  RefreshCw,
  LogOut,
  MapPin,
  GitMerge,
  MessagesSquare,
  NotebookPen,
  Users,
  Send,
  Trash2,
  ArrowRight,
  PackageOpen,
} from 'lucide-react';
import { mobilePlans, lowStock } from '@/lib/warehouse/nakil';
import {
  directions,
  within,
  validRange,
  type MergeMode,
} from '@/lib/warehouse/merge-mode';
import QuantityRange from '../warehouse-management/QuantityRange';
import { floorOf } from '@/lib/warehouse/types';
import {
  matches,
  group,
  type Result,
  type Snapshot,
} from '@/lib/warehouse/nakil';
import { request, SessionExpired } from './request';
import './panel.css';
import { CheckCircle2 } from 'lucide-react';
import { useMemo } from 'react';
import type { Completion } from '@/lib/warehouse/nakil';
import { taskKey } from '@/lib/warehouse/nakil';
import Inbox from './Inbox';

const menu = {
  stock: [MapPin, 'Adresler', 'Boş ve düşük stoklu adresler'],
  plans: [GitMerge, 'Birleştirme önerileri', 'Kaynak, hedef ve taşınacak adet'],
  forum: [MessagesSquare, 'Nakil iletişim', 'Ekip ve nakil sorumlusu'],
  notes: [NotebookPen, 'Not al', 'Sadece sana özel notlar'],
  members: [Users, 'Personel hesapları', 'Giriş oluştur ve erişimi yönet'],
} as const;
type Page = keyof typeof menu;
const staff: Page[] = ['stock', 'plans', 'forum', 'notes'];
const managers: Page[] = ['members', 'forum'];
const date = (value: string) =>
  new Date(value).toLocaleString('tr-TR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Istanbul',
  });
function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

export default function Panel({ admin = false }: { admin?: boolean }) {
  const [user, setUser] = useState(admin ? 'Nakil sorumlusu' : '');
  const [page, setPage] = useState<Page | null>(null);
  const [result, setResult] = useState<Result>({});
  const [busy, setBusy] = useState(!admin);
  const [error, setError] = useState('');
  const [reset, setReset] = useState('');
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (admin) return;
    let live = true;
    request(false, 'me')
      .then((r) => {
        if (live) setUser(r.name ?? '');
      })
      .catch((e) => {
        if (live && !(e instanceof SessionExpired)) setError(e.message);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [admin]);
  function home() {
    setPage(null);
    setReset('');
    setResult({});
    setError('');
    setNote('');
    setDraft('');
  }
  async function call(action: string, values: object = {}) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const data = await request(admin, action, values);
      if (action === 'logout' || action === 'login') {
        home();
        setUser(data.name ?? '');
        return true;
      }
      if (action === 'complete' || action === 'undo') {
        setResult((old) => ({ ...old, completions: data.completions }));
        return true;
      }
      if ('before' in values)
        setResult((old) => ({
          ...data,
          entries: [...(old.entries ?? []), ...(data.entries ?? [])],
        }));
      else setResult(data);
      if (action === 'reset' || action === 'create') {
        setReset('');
        setNote(
          action === 'create' ? 'Hesap oluşturuldu.' : 'Şifre yenilendi.',
        );
      }
      return true;
    } catch (e) {
      if (e instanceof SessionExpired) {
        home();
        setUser('');
        if (admin) location.replace('/warehouse-management');
      }
      setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="nk" lang="tr">
      <header>
        <div>
          <span>
            <b>hepsiburada</b> Düzce Depo
          </span>
          {admin ? (
            <a href="/warehouse-management">Rapor merkezi</a>
          ) : (
            user && (
              <button disabled={busy} onClick={() => void call('logout')}>
                <LogOut size={17} />
                Çıkış
              </button>
            )
          )}
        </div>
      </header>
      <main>
        {!user ? (
          busy ? (
            <p>Kontrol ediliyor…</p>
          ) : (
            <form
              className="nk-card nk-login"
              onSubmit={(e) => void call('login', fields(e))}
            >
              <i>
                <PackageOpen />
              </i>
              <h1>Nakil ekibi</h1>
              <p>Nakil sorumlusunun verdiği bilgilerle giriş yap.</p>
              <Credentials />
              <button className="nk-primary">
                Giriş yap <ArrowRight size={18} />
              </button>
            </form>
          )
        ) : !page ? (
          <>
            <small> {admin ? 'EKİP YÖNETİMİ' : 'NAKİL EKİBİ'}</small>
            <h1>{admin ? 'Nakil ekibi' : 'Merhaba, ' + user}</h1>
            {admin ? (
              <p>
                Personel giriş adresi <a href="/nakil">/nakil</a>
              </p>
            ) : (
              <p>Hangi işlemi yapmak istiyorsun?</p>
            )}
            <section>
              {(admin ? managers : staff).map((key) => {
                const [Icon, title, desc] = menu[key];
                return (
                  <button
                    key={key}
                    className={'nk-card nk-tool ' + key}
                    onClick={() => {
                      setPage(key);
                      void call(key);
                    }}
                  >
                    <i>
                      <Icon />
                    </i>
                    <span>
                      {title}
                      <em>{desc}</em>
                    </span>
                    <ChevronRight size={19} />
                  </button>
                );
              })}
            </section>
          </>
        ) : (
          <>
            <div className="nk-row">
              <button aria-label="Geri" disabled={busy} onClick={home}>
                <ArrowLeft />
              </button>
              <h1>{menu[page][1]}</h1>
              <button
                disabled={busy}
                aria-label="Yenile"
                onClick={() => void call(page)}
              >
                <RefreshCw size={19} />
              </button>
            </div>
            {page === 'members' && admin && (
              <>
                <form
                  className="nk-card"
                  onSubmit={async (e) => {
                    const form = e.currentTarget;
                    if (await call('create', fields(e))) form.reset();
                  }}
                >
                  <h2>Yeni personel</h2>
                  <label>
                    Ad soyad
                    <input required name="name" maxLength={64} />
                  </label>
                  <Credentials create />
                  <button className="nk-primary" disabled={busy}>
                    Hesap oluştur
                  </button>
                </form>
                {note && <p role="status">{note}</p>}
                {result.members?.map((m) => (
                  <article className="nk-card" key={m.id}>
                    <h2>{m.name}</h2>
                    <p>
                      @{m.username} · {m.active ? 'Aktif' : 'Kapalı'}
                    </p>
                    <div className="nk-row">
                      <button
                        disabled={busy}
                        onClick={() => setReset(reset === m.id ? '' : m.id)}
                      >
                        Şifre yenile
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => void call('toggle', { id: m.id })}
                      >
                        {m.active ? 'Erişimi kapat' : 'Erişimi aç'}
                      </button>
                    </div>
                    {reset === m.id && (
                      <form
                        onSubmit={(e) =>
                          void call('reset', { ...fields(e), id: m.id })
                        }
                      >
                        <Password create />
                        <button className="nk-primary" disabled={busy}>
                          Kaydet ve oturumu kapat
                        </button>
                      </form>
                    )}
                  </article>
                ))}
              </>
            )}
            {(page === 'notes' || page === 'forum') && (
              <>
                <form
                  className="nk-card"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await call(page, { body: draft })) setDraft('');
                  }}
                >
                  <label>
                    {page === 'notes'
                      ? 'Yalnızca sen görebilirsin'
                      : 'Tüm ekip görebilir'}
                    <textarea
                      value={draft}
                      required
                      maxLength={1500}
                      rows={3}
                      placeholder={
                        page === 'notes' ? 'Notunu yaz…' : 'Ekibe mesaj yaz…'
                      }
                      onChange={(e) => setDraft(e.target.value)}
                      disabled={busy}
                    />
                  </label>
                  <button
                    className="nk-primary"
                    disabled={busy || !draft.trim()}
                  >
                    <Send size={17} />
                    {page === 'notes' ? 'Notu kaydet' : 'Gönder'}
                  </button>
                </form>
                {result.entries?.length === 0 && <p>Henüz kayıt yok.</p>}
                {result.entries?.map((item) => (
                  <article className="nk-card" key={item.id}>
                    <div className="nk-row">
                      {page === 'forum' && (
                        <h2 className={item.manager ? 'nk-orange' : ''}>
                          {item.name}
                        </h2>
                      )}
                      <time>{date(item.created_at)}</time>
                      {item.mine && (
                        <button
                          aria-label={
                            page === 'notes' ? 'Notu sil' : 'Mesajı sil'
                          }
                          disabled={busy}
                          onClick={() => {
                            if (
                              confirm(
                                page === 'notes'
                                  ? 'Bu not silinsin mi?'
                                  : 'Mesaj herkesten silinsin mi?',
                              )
                            )
                              void call(page, { id: item.id });
                          }}
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                    <div className="nk-body">{item.body}</div>
                  </article>
                ))}
                {!!result.entries?.length && result.more && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void call(page, { before: result.entries?.at(-1)?.id })
                    }
                  >
                    Daha eski kayıtlar
                  </button>
                )}
              </>
            )}
            {(page === 'plans' || page === 'stock') &&
              (result.data ? (
                <Stock
                  key={result.data.loaded}
                  data={result.data}
                  plans={page === 'plans'}
                  completions={result.completions}
                  busy={busy}
                  call={call}
                />
              ) : (
                !busy && !error && <p>Henüz ZLX listesi paylaşılmadı.</p>
              ))}
            {busy && <p role="status">İşleniyor…</p>}
          </>
        )}
        {error && (
          <p className="nk-error" role="alert">
            {error}
          </p>
        )}
      </main>
      {user && !page && <Inbox admin={admin} disabled={busy} />}
    </div>
  );
}
function Credentials({ create = false }) {
  return (
    <>
      <label>
        Kullanıcı adı
        <input
          autoCapitalize="none"
          autoComplete="username"
          name="username"
          required
          pattern="[a-zA-Z0-9._\-]{3,40}"
          title="3–40 karakter, İngilizce harf, sayı, nokta, alt çizgi veya tire"
        />
      </label>
      <Password create={create} />
    </>
  );
}
function Password({ create }: { create: boolean }) {
  return (
    <label>
      Şifre
      <input
        type="password"
        name="password"
        required
        autoComplete={create ? 'new-password' : 'current-password'}
        minLength={12}
        maxLength={128}
        placeholder={create ? 'En az 12 karakter' : ''}
      />
    </label>
  );
}
function Stock({
  data,
  plans,
  completions,
  busy,
  call,
}: {
  data: Snapshot;
  plans: boolean;
  completions?: Completion[];
  busy: boolean;
  call: (action: string, values: object) => Promise<boolean | undefined>;
}) {
  const done = useMemo(
    () =>
      new Map(
        (completions ?? []).map((c) => [
          taskKey(c.source, c.sku, c.quantity),
          c,
        ]),
      ),
    [completions],
  );
  const [pending, setPending] = useState('');
  async function mark(row: Snapshot['plans'][number], previous?: Completion) {
    if (previous && !confirm('Bu nakli tekrar bekliyor olarak işaretle?'))
      return;
    const [source, target, quantity, , sku] = row;
    setPending(taskKey(source, sku, quantity));
    try {
      await call(previous ? 'undo' : 'complete', {
        report: data.loaded,
        source,
        target: previous?.target ?? target,
        sku,
        quantity,
      });
    } finally {
      setPending('');
    }
  }
  const [low, setLow] = useState(false);
  const [stockLimit, setStockLimit] = useState('5');
  const maximum = Number(stockLimit);
  const invalidLimit = !Number.isSafeInteger(maximum) || maximum < 1;
  const [floor, setFloor] = useState('');
  const [rack, setRack] = useState('');
  const [limit, setLimit] = useState(30);
  const [mode, setMode] = useState<MergeMode>('all');
  const [range, setRange] = useState({ min: '', max: '' });
  const rows = plans
    ? mobilePlans(data, mode)
    : data.addresses.filter((r) => (low ? r[1] > 0 : r[1] === 0));
  const groups = [
    ...new Set(
      rows.filter((r) => matches(r[0], floor, '')).map((r) => group(r[0])),
    ),
  ].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
  const visible = rows.filter(
    (r) =>
      matches(r[0], floor, rack) &&
      (r.length === 2
        ? !low || lowStock(r[1], maximum)
        : validRange(range) && within(r[2], range)),
  );
  return (
    <>
      <p>ZLX yükleme · {date(data.loaded)}</p>
      {!plans && (
        <div className="nk-switch">
          {['Boş adresler', 'Düşük stok'].map((title, i) => (
            <button
              key={title}
              aria-pressed={low === !!i}
              onClick={() => {
                setLow(!!i);
                setRack('');
                setLimit(30);
              }}
            >
              {title}
            </button>
          ))}
        </div>
      )}
      {!plans && low && (
        <>
          <label>
            En fazla stok adedi
            <input
              inputMode="numeric"
              type="number"
              min="1"
              step="1"
              value={stockLimit}
              placeholder="Örn. 20"
              aria-invalid={invalidLimit}
              onChange={(e) => {
                setStockLimit(e.target.value);
                setLimit(30);
              }}
            />
          </label>
          {invalidLimit ? (
            <p role="alert">1 veya daha büyük bir tam sayı girin.</p>
          ) : (
            !data.fullStock &&
            maximum > 5 && (
              <p role="status">
                Bu eski listede yalnızca 1–5 adetli adresler var. Daha yüksek
                stokları görmek için nakil sorumlusunun ZLX raporunu yeniden
                yüklemesi gerekiyor.
              </p>
            )
          )}
        </>
      )}
      {plans && (
        <>
          <label>
            Birleştirme türü
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as MergeMode);
                setRack('');
                setLimit(30);
              }}
            >
              {Object.entries(directions).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {mode !== 'all' && !data.alternatives && (
            <p>
              Mevcut öneriler filtrelendi. Tüm alternatifler için ZLX
              sonuçlarını yeniden paylaşın.
            </p>
          )}
          <div className="nk-grid">
            <QuantityRange
              value={range}
              change={(next) => {
                setRange(next);
                setLimit(30);
              }}
            />
          </div>
        </>
      )}
      <div className="nk-grid">
        <label>
          {plans ? 'Kaynak kat' : 'Kat'}
          <select
            value={floor}
            onChange={(e) => {
              setFloor(e.target.value);
              setRack('');
              setLimit(30);
            }}
          >
            <option value="">Tüm katlar</option>
            <option>KAT0</option>
            <option>Zemin</option>
          </select>
        </label>
        <label>
          {plans ? 'Kaynak lokasyon' : 'Lokasyon'}
          <select
            value={rack}
            onChange={(e) => {
              setRack(e.target.value);
              setLimit(30);
            }}
          >
            <option value="">Tümü</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
      </div>
      <p>
        {visible.length.toLocaleString('tr-TR')} sonuç ·{' '}
        {plans ? 'Hedef kapasitesini kontrol et.' : 'Adresi sahada kontrol et.'}
      </p>
      {plans && (
        <>
          <p role="status">
            Yapıldı ·{' '}
            {
              visible.filter(
                (r) => r.length === 6 && done.has(taskKey(r[0], r[4], r[2])),
              ).length
            }{' '}
            / {visible.length} · Güncel durum için Yenile’ye dokun.
          </p>
        </>
      )}
      {visible.slice(0, limit).map((r, i) => {
        const key = r.length === 6 ? taskKey(r[0], r[4], r[2]) : '';
        const completion = done.get(key);
        return r.length === 2 ? (
          <article key={i} className="nk-card nk-row">
            <h2>{r[0]}</h2>
            <em>{floorOf(r[0])}</em>
            <strong>{r[1] ? r[1] + ' adet' : 'Boş'}</strong>
          </article>
        ) : (
          <article
            key={i}
            className={'nk-card' + (completion ? ' nk-completed' : '')}
          >
            <div className="nk-row">
              <em>{r[4]}</em>
              <button
                className="nk-finish"
                disabled={busy || !completions || !!completion}
                onClick={() => void mark(r)}
              >
                <CheckCircle2 size={18} />
                {pending === key ? 'Kaydediliyor…' : 'Yapıldı'}
              </button>
            </div>
            <h2>{r[5]}</h2>
            <div className="nk-route">
              <span>
                <em>Kaynak</em>
                {r[0]}
                <em>
                  {r[2]} adet{completion ? ' taşındı' : ' taşı'}
                </em>
              </span>
              <ArrowRight size={18} />
              <span>
                <em>{completion ? 'Gerçek hedef' : 'Hedef'}</em>
                {completion?.target ?? r[1]}
                {!completion && <em>{r[3]} adet var</em>}
              </span>
            </div>
            {completion && (
              <div className="nk-receipt">
                <span>
                  {completion.name} · {date(completion.completed)}
                </span>
                {completion.mine && (
                  <button
                    disabled={busy}
                    onClick={() => void mark(r, completion)}
                  >
                    Geri al
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}

      {visible.length > limit && (
        <button className="nk-primary" onClick={() => setLimit(limit + 30)}>
          Daha fazla göster
        </button>
      )}
    </>
  );
}
