'use client';
import { useState } from 'react';
import { snapshot } from '@/lib/warehouse/nakil';
import type { Analysis, Address } from '@/lib/warehouse/types';
import { request } from '../nakil/request';
export default function Publish({
  analysis,
  plan,
  loaded,
}: {
  analysis: Analysis;
  plan: Address[];
  loaded: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function publish() {
    if (
      !confirm(
        'Tam ZLX raporunu kullandınız mı? Boş adresler, 1–5 adetli adresler ve tüm birleştirme önerileri ekipteki önceki listenin yerini alacak.',
      )
    )
      return;
    setBusy(true);
    try {
      await request(true, 'publish', {
        data: snapshot(analysis, plan, loaded),
      });
      setMessage('Listeler nakil ekibiyle paylaşıldı.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Paylaşılamadı.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button className="wm-secondary" disabled={busy} onClick={publish}>
        {busy ? 'Paylaşılıyor…' : 'ZLX sonuçlarını ekiple paylaş'}
      </button>{' '}
      <span role="status">{message}</span>
    </div>
  );
}
