import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, validSession } from '@/lib/warehouse/auth';
import Panel from '../../nakil/Panel';
export const metadata = {
  title: 'Ekip yönetimi | Düzce Depo',
  robots: { index: false, follow: false },
};
export default async function Page() {
  if (!validSession((await cookies()).get(COOKIE)?.value))
    redirect('/warehouse-management');
  return <Panel admin />;
}
