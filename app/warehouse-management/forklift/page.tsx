import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {COOKIE,validSession} from '../../../lib/warehouse/auth';
import ForkliftClient from './ForkliftClient';
import '../warehouse.css';
import './forklift.css';
export const dynamic='force-dynamic';
export const metadata={title:'Forklift Vardiya Yönetimi | CleanGuy',robots:{index:false,follow:false}};
export default async function Page(){if(!validSession((await cookies()).get(COOKIE)?.value))redirect('/warehouse-management');return <ForkliftClient/>;}
