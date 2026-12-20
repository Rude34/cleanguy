'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  MessageCircle,
  Send,
  Trash2,
  X,
  Search,
} from 'lucide-react';
import type { Entry, Result } from '@/lib/warehouse/nakil';
import { request, SessionExpired } from './request';
import './inbox.css';

type Contact = NonNullable<Result['contacts']>[number];
const time = (s: string) =>
  new Date(s).toLocaleString('tr-TR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul',
  });
const initial = (name: string) => name.charAt(0).toLocaleUpperCase('tr-TR');
function failure(e: unknown) {
  if (e instanceof SessionExpired) location.reload();
  return e instanceof Error ? e.message : 'Bağlantı kurulamadı.';
}

// One request at a time. Hidden tabs don't poll or acknowledge messages.
function useRefresh(
  refresh: () => Promise<void>,
  seconds: number,
  enabled = true,
) {
  const latest = useRef(refresh);
  useLayoutEffect(() => {
    latest.current = refresh;
  });
  useEffect(() => {
    if (!enabled) return;
    let running = false;
    async function tick() {
      if (running || document.hidden) return;
      running = true;
      try {
        await latest.current();
      } finally {
        running = false;
      }
    }
    void tick();
    const timer = setInterval(tick, seconds * 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [seconds, enabled]);
}
function Count({ n }: { n: number }) {
  return n > 0 ? (
    <span className="dm-count" aria-label={n + ' okunmamış mesaj'}>
      {n > 99 ? '99+' : n}
    </span>
  ) : null;
}
export default function Inbox({
  admin,
  disabled,
}: {
  admin: boolean;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [peer, setPeer] = useState<Contact>();
  const [count, setCount] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  useRefresh(
    async () => {
      try {
        const r = await request(admin, 'unread');
        if (!dialog.current?.open) setCount(r.unread ?? 0);
      } catch (e) {
        failure(e);
      }
    },
    30,
    !open && !disabled,
  );
  function back() {
    if (peer) setPeer(undefined);
    else dialog.current?.close();
  }
  return (
    <>
      <button
        className="dm-fab"
        aria-label={'Özel mesajlar, ' + count + ' okunmamış'}
        disabled={disabled}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <MessageCircle size={28} />
        <Count n={count} />
      </button>
      <dialog
        ref={dialog}
        className="dm"
        aria-label="Özel mesajlar"
        onCancel={(e) => {
          e.preventDefault();
          back();
        }}
        onClose={() => {
          setOpen(false);
          setPeer(undefined);
        }}
      >
        {open && (
          <>
            <div className="dm-title">
              {peer && (
                <button aria-label="Sohbetlere dön" onClick={back}>
                  <ArrowLeft />
                </button>
              )}
              <div>
                <h2>{peer?.name ?? 'Özel mesajlar'}</h2>
                <em>{peer ? 'Özel sohbet' : 'Nakil ekibi'}</em>
              </div>
              <button
                aria-label="Mesajları kapat"
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </div>
            {peer ? (
              <Thread
                key={peer.id}
                admin={admin}
                peer={peer.id}
                draft={drafts[peer.id] ?? ''}
                setDraft={(value) =>
                  setDrafts((prev) => ({ ...prev, [peer.id]: value }))
                }
              />
            ) : (
              <Contacts admin={admin} choose={setPeer} total={setCount} />
            )}
          </>
        )}
      </dialog>
    </>
  );
}
function Contacts({
  admin,
  choose,
  total,
}: {
  admin: boolean;
  choose: (p: Contact) => void;
  total: (n: number) => void;
}) {
  const [list, setList] = useState<Contact[]>();
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  useRefresh(async () => {
    try {
      const { contacts = [] } = await request(admin, 'direct');
      setList(contacts);
      total(contacts.reduce((n, c) => n + c.unread, 0));
      setError('');
    } catch (e) {
      setError(failure(e));
    }
  }, 15);
  const visible = list?.filter((c) =>
    c.name
      .toLocaleLowerCase('tr-TR')
      .includes(search.trim().toLocaleLowerCase('tr-TR')),
  );
  return (
    <>
      <div className="dm-search">
        <Search size={18} />
        <input
          type="search"
          placeholder="Kişi ara"
          aria-label="Kişi ara"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="dm-list">
        {error ? (
          <p role="alert">{error}</p>
        ) : !visible ? (
          <p>Yükleniyor…</p>
        ) : !visible.length ? (
          <p>Kişi bulunamadı.</p>
        ) : null}
        {visible?.map((c) => (
          <button key={c.id} onClick={() => choose(c)}>
            <span className="dm-avatar">{initial(c.name)}</span>
            <span className="dm-person">
              <b>{c.name}</b>
              <em>{c.preview || 'Sohbet başlat'}</em>
            </span>
            <span>
              <time>{c.latest && time(c.latest)}</time>
              <Count n={c.unread} />
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
function Thread({
  admin,
  peer,
  draft,
  setDraft,
}: {
  admin: boolean;
  peer: string;
  draft: string;
  setDraft: (value: string) => void;
}) {
  const [items, setItems] = useState<Entry[]>();
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sendError, setSendError] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const scroll = useRef<number | 'bottom' | null>('bottom');
  const version = useRef(0);
  const reading = useRef(new Set<string>());
  async function load(
    values: { body?: string; id?: string; before?: string } = {},
  ) {
    const seq = ++version.current;
    const { entries = [], more: older } = await request(admin, 'direct', {
      peer,
      ...values,
    });
    if (seq !== version.current) return;
    const el = log.current;
    if (!el) return;
    if (values.before) {
      scroll.current = el.scrollHeight - el.scrollTop;
      setItems((old) => [...(old ?? []), ...entries]);
      setMore(!!older);
    } else {
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      if (!items || atBottom || values.body) scroll.current = 'bottom';
      const last = entries.at(-1);
      const tail =
        older && last
          ? (items?.filter(
              (m) => BigInt(m.id) < BigInt(last.id) && m.id !== values.id,
            ) ?? [])
          : [];
      setItems([...entries, ...tail]);
      setMore(!!older && (!tail.length || more));
    }
    setError('');
  }
  useRefresh(
    async () => {
      try {
        await load();
      } catch (e) {
        setError(failure(e));
      }
    },
    8,
    !busy,
  );
  useLayoutEffect(() => {
    const el = log.current;
    if (!el || !items) return;
    if (scroll.current !== null)
      el.scrollTop =
        el.scrollHeight - (scroll.current === 'bottom' ? 0 : scroll.current);
    scroll.current = null;
    const observer = new IntersectionObserver(
      (changes) => {
        if (document.hidden || !el.isConnected) return;
        const ids = changes
          .filter((c) => c.isIntersecting)
          .map((c) => (c.target as HTMLElement).dataset.unread!)
          .filter((id) => !reading.current.has(id));
        if (!ids.length) return;
        for (let i = 0; i < ids.length; i += 50) {
          const batch = ids.slice(i, i + 50);
          batch.forEach((id) => reading.current.add(id));
          request(admin, 'read', { ids: batch }).catch((e) => {
            batch.forEach((id) => reading.current.delete(id));
            setError(failure(e));
          });
        }
      },
      { root: el },
    );
    el.querySelectorAll('[data-unread]').forEach((node) =>
      observer.observe(node),
    );
    return () => observer.disconnect();
  }, [items, admin]);
  async function act(values: { body?: string; id?: string; before?: string }) {
    if (busy) return;
    setBusy(true);
    setSendError('');
    try {
      await load(values);
      if (values.body) {
        setDraft('');
      }
    } catch (e) {
      setSendError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div ref={log} className="dm-log" role="log" aria-label="Mesajlar">
        {more && (
          <button
            disabled={busy}
            onClick={() => void act({ before: items?.at(-1)?.id })}
          >
            Önceki mesajlar
          </button>
        )}
        {!items && !error && <p>Yükleniyor…</p>}
        {items?.length === 0 && <p>İlk mesajı sen gönder.</p>}
        {items
          ?.slice()
          .reverse()
          .map((m) => (
            <div
              key={m.id}
              data-unread={!m.mine && m.unread ? m.id : undefined}
              className={'dm-bubble' + (m.mine ? ' mine' : '')}
            >
              <div>{m.body}</div>
              <footer>
                <time>{time(m.created_at)}</time>
                {m.mine && (
                  <button
                    aria-label="Mesajı sil"
                    disabled={busy}
                    onClick={() => {
                      if (confirm('Mesaj her iki taraftan silinsin mi?'))
                        void act({ id: m.id });
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </footer>
            </div>
          ))}
      </div>
      {(error || sendError) && <p role="alert">{sendError || error}</p>}
      <form
        className="dm-compose"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) void act({ body: draft.trim() });
        }}
      >
        <textarea
          rows={2}
          aria-label="Özel mesaj"
          placeholder="Mesaj yaz…"
          maxLength={1500}
          value={draft}
          readOnly={busy}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
        />
        <button aria-label="Gönder" disabled={busy || !draft.trim()}>
          <Send size={21} />
        </button>
      </form>
    </>
  );
}
