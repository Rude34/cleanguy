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
import { mobilePlans } from '@/lib/warehouse/nakil';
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

const menu = {
  stock: [MapPin, 'Adresler', 'Boş ve düşük stoklu adresler'],
  plans: [GitMerge, 'Birleştirme önerileri', 'Kaynak, hedef ve taşınacak adet'],
  forum: [MessagesSquare, 'Nakil iletişim', 'Ekip ve depo sorumluları'],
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
  const [user, setUser] = useState(admin ? 'Depo sorumlusu' : '');
  const [page, setPage] = useState<Page | null>(null);
  const [result, setResult] = useState<Result>({});
  const [busy, setBusy] = useState(!admin);
  const [error, setError] = useState('');
  const [reset, setReset] = useState('');
  const [peer, setPeer] = useState<string | null>(null);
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
    setPeer(null);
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
      const target = 'peer' in values ? values.peer : peer;
      const direct = action === 'forum' && target !== null;
      const data = await request(
        admin,
        direct ? 'direct' : action === 'plans' ? 'stock' : action,
        direct ? { ...values, peer: target } : values,
      );
      if (action === 'logout' || action === 'login') {
        home();
        setUser(data.name ?? '');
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
  function switchChat(next: string | null) {
    if (busy || next === peer) return;
    if (
      draft.trim() &&
      !confirm(
        'Sohbet değişince yazdığınız taslak silinecek. Devam edilsin mi?',
      )
    )
      return;
    setDraft('');
    setPeer(next);
    setResult({});
    void call('forum', { peer: next });
  }
  const recipient = result.contacts?.find((p) => p.id === peer);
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
              <p>Depo sorumlusunun verdiği bilgilerle giriş yap.</p>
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
            {page === 'forum' && (
              <>
                <div className="nk-switch">
                  <button
                    disabled={busy}
                    aria-pressed={peer === null}
                    onClick={() => switchChat(null)}
                  >
                    Tüm ekip
                  </button>
                  <button
                    disabled={busy}
                    aria-pressed={peer !== null}
                    onClick={() => switchChat('')}
                  >
                    Özel mesaj
                  </button>
                </div>
                {peer !== null && (
                  <label>
                    Alıcı
                    <select
                      disabled={busy}
                      value={peer}
                      onChange={(e) => switchChat(e.target.value)}
                    >
                      <option value="">Kişi seç</option>
                      {result.contacts?.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.latest ? ' · ' + date(c.latest) : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {peer === '' &&
                  result.contacts?.map((c) => (
                    <button
                      key={c.id}
                      className="nk-card nk-tool"
                      disabled={busy}
                      onClick={() => switchChat(c.id)}
                    >
                      <span>
                        {c.name}
                        <em>
                          {c.latest
                            ? 'Son mesaj · ' + date(c.latest)
                            : 'Sohbet başlat'}
                        </em>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                  ))}
                {peer === '' && result.contacts?.length === 0 && (
                  <p>Aktif personel yok.</p>
                )}
              </>
            )}
            {(page === 'notes' ||
              (page === 'forum' && (peer === null || recipient))) && (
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
                      : recipient
                        ? 'Özel mesaj · ' + recipient.name
                        : 'Tüm ekip görebilir'}
                    <textarea
                      value={draft}
                      required
                      maxLength={1500}
                      rows={3}
                      placeholder={
                        page === 'notes'
                          ? 'Notunu yaz…'
                          : recipient
                            ? 'Özel mesaj yaz…'
                            : 'Ekibe mesaj yaz…'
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
                <Stock data={result.data} plans={page === 'plans'} />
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
function Stock({ data, plans }: { data: Snapshot; plans: boolean }) {
  const [low, setLow] = useState(false);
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
      (r.length === 2 || (validRange(range) && within(r[2], range))),
  );
  return (
    <>
      <p>ZLX yükleme · {date(data.loaded)}</p>
      {!plans && (
        <div className="nk-switch">
          {['Boş adresler', 'Düşük stok (1–5)'].map((title, i) => (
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
      {visible.slice(0, limit).map((r, i) =>
        r.length === 2 ? (
          <article key={i} className="nk-card nk-row">
            <h2>{r[0]}</h2>
            <em>{floorOf(r[0])}</em>
            <strong>{r[1] ? r[1] + ' adet' : 'Boş'}</strong>
          </article>
        ) : (
          <article key={i} className="nk-card">
            <em>{r[4]}</em>
            <h2>{r[5]}</h2>
            <div className="nk-route">
              <span>
                <em>Kaynak</em>
                {r[0]}
                <em>{r[2]} adet taşı</em>
              </span>
              <ArrowRight size={18} />
              <span>
                <em>Hedef</em>
                {r[1]}
                <em>{r[3]} adet var</em>
              </span>
            </div>
          </article>
        ),
      )}
      {visible.length > limit && (
        <button className="nk-primary" onClick={() => setLimit(limit + 30)}>
          Daha fazla göster
        </button>
      )}
    </>
  );
}
