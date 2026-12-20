import { useEffect, useState, useRef } from 'react';
import {
  taskKey,
  type Completion,
  type Result,
  type Snapshot,
} from '@/lib/warehouse/nakil';
import { request, SessionExpired } from './request';

type Row = Snapshot['plans'][number];
export function useCompletions(report: string, enabled: boolean) {
  const [done, setDone] = useState<Map<string, Completion>>();
  const [pending, setPending] = useState('');
  const [warning, setWarning] = useState('');
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const writing = useRef(false);

  const revision = useRef<string>(undefined);
  function update(r: Result) {
    const items = r.completions;
    revision.current = r.revision;
    if (items)
      setDone(
        new Map(items.map((c) => [taskKey(c.source, c.sku, c.quantity), c])),
      );
    setWarning('');
  }
  function message(e: unknown) {
    if (e instanceof SessionExpired) location.reload();
    return e instanceof Error ? e.message : 'Durum güncellenemedi.';
  }
  useEffect(() => {
    if (!enabled) return;
    let loading = false,
      active = true;
    async function refresh() {
      if (document.hidden || loading || writing.current) return;
      loading = true;
      const id = ++sequence.current;
      try {
        const r = await request(false, 'progress', {
          report,
          revision: revision.current,
        });
        if (active && sequence.current === id) update(r);
      } catch (e) {
        if (active && sequence.current === id) setWarning(message(e));
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [report, enabled]);
  async function mark(row: Row, previous?: Completion) {
    const [source, target, quantity, , sku] = row;
    if (writing.current || !done || warning) return;
    if (previous && !confirm('Bu nakli tekrar bekliyor olarak işaretle?'))
      return;
    const id = ++sequence.current;
    writing.current = true;
    setPending(taskKey(source, sku, quantity));
    setError('');
    try {
      const r = await request(false, previous ? 'undo' : 'complete', {
        report,
        source,
        target: previous?.target ?? target,
        sku,
        quantity,
      });
      if (id === sequence.current) update(r);
    } catch (e) {
      if (id !== sequence.current) return;
      setError(message(e));
      try {
        const r = await request(false, 'progress', {
          report,
          revision: revision.current,
        });
        if (id === sequence.current) update(r);
      } catch (err) {
        if (id === sequence.current) setWarning(message(err));
      }
    } finally {
      writing.current = false;
      setPending('');
    }
  }
  return { done, pending, mark, warning, error };
}
