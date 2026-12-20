import type { Result } from '@/lib/warehouse/nakil';
export class SessionExpired extends Error {}
export async function request(
  admin: boolean,
  action: string,
  fields: object = {},
): Promise<Result> {
  const response = await fetch(
    admin ? '/warehouse-management/ekip/api' : '/nakil/api',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...fields }),
    },
  );
  const result = await response
    .json()
    .catch(() => ({ error: 'İstek tamamlanamadı.' }));
  if (response.status === 401 && action !== 'login')
    throw new SessionExpired(result.error);
  if (!response.ok) throw Error(result.error);
  return result;
}
