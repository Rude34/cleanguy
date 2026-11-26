import { cookies } from 'next/headers';
import { configured, COOKIE, validSession } from '../../lib/warehouse/auth';
import WarehouseClient from './WarehouseClient';
import Login from './Login';
import './warehouse.css';
export const metadata={title:'Depo Yönetimi • ZLX | CleanGuy Tech',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function Page() {
  const authenticated=validSession((await cookies()).get(COOKIE)?.value);
  return authenticated?<WarehouseClient/>:<Login configured={configured()}/>;
}
