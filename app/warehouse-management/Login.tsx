'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Warehouse, LockKeyhole, ArrowRight } from 'lucide-react';
export default function Login({configured}:{configured:boolean}) {
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError('');
    const password=new FormData(event.currentTarget).get('password');
    try {const response=await fetch('/api/warehouse/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});const result=await response.json();if(!response.ok)throw new Error(result.error);window.location.reload();}
    catch(e){setError(e instanceof Error?e.message:'Oturum açılamadı.');setBusy(false);}
  }
  return <main className="wm wm-login"><section><div className="wm-logo"><Warehouse size={28}/></div><p className="wm-eyebrow">CLEANGUY TECH / DEPO OPERASYONLARI</p><h1>Stok verisinden<br/>net aksiyonlara.</h1><p>ZLX raporlarınızı analiz edin ve aynı SKU için adres birleştirme işlerinizi planlayın.</p><div className="wm-private"><LockKeyhole size={18}/> Raporlar yalnızca bu tarayıcıda işlenir.</div></section><form onSubmit={submit} className="wm-card"><p className="wm-eyebrow">YETKİLİ ERİŞİM</p><h2>Depo yönetimine giriş</h2><p>Ekibiniz için tanımlanan erişim şifresini girin.</p>{!configured&&<div className="wm-notice">Kurulum gerekli: sunucuda WAREHOUSE_ACCESS_PASSWORD (en az 12 karakter) ve WAREHOUSE_SESSION_SECRET (en az 32 karakter) tanımlayın.</div>}<label>Erişim şifresi<input name="password" type="password" autoComplete="current-password" required minLength={12} maxLength={256}/></label>{error&&<p role="alert" className="wm-error">{error}</p>}<button className="wm-primary" disabled={!configured||busy}>{busy?'Doğrulanıyor…':'Giriş yap'}<ArrowRight size={17}/></button><Link href="/">Ana siteye dön</Link></form></main>;
}
