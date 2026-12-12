'use client';
import Link from 'next/link';
import WarehouseBrand from './WarehouseBrand';
import { useState, type FormEvent } from 'react';
import { LockKeyhole, ArrowRight, Eye, EyeOff } from 'lucide-react';
export default function Login({configured}:{configured:boolean}) {
  const [visible,setVisible]=useState(false);
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError('');
    const password=new FormData(event.currentTarget).get('password');
    try {const response=await fetch('/api/warehouse/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});const result=await response.json();if(!response.ok)throw new Error(result.error);window.location.reload();}
    catch(e){setError(e instanceof Error?e.message:'Oturum açılamadı.');setBusy(false);}
  }
  return <main className="wm wm-login hb-warehouse">
    <section className="login-shell">
      <WarehouseBrand/>
      <form onSubmit={submit} className="wm-card">
        <h1>Depo yönetimine giriş</h1>
        <p>Rapor merkezine ulaşmak için ekip şifrenizi girin.</p>
        {!configured&&<div className="wm-notice">Depo erişimi henüz yapılandırılmadı.</div>}
        <label htmlFor="warehouse-password">Erişim şifresi</label>
        <div className="login-password">
          <input id="warehouse-password" name="password" type={visible?'text':'password'} autoComplete="current-password" required minLength={12} maxLength={256}/>
          <button type="button" aria-label={visible?'Şifreyi gizle':'Şifreyi göster'} onClick={()=>setVisible(v=>!v)}>
            {visible?<EyeOff size={19}/>:<Eye size={19}/>}
          </button>
        </div>
        {error&&<p role="alert" className="wm-error">{error}</p>}
        <button type="submit" className="wm-primary" disabled={!configured||busy}>{busy?'Doğrulanıyor…':'Giriş yap'}<ArrowRight size={18}/></button>
        <div className="wm-private"><LockKeyhole size={15}/>Raporlar yalnızca bu tarayıcıda işlenir.</div>
      </form>
      <Link href="/">Ana siteye dön</Link>
    </section>
  </main>;
}
