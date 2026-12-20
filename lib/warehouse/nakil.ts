import { emptyAddresses } from './availability';
import { floorOf, rackOf, type Analysis, type Address } from './types';

export type Snapshot = {
  loaded: string;
  addresses: [string, number][];
  plans: [string, string, number, number, string, string][];
};
export type Member = {
  id: string;
  name: string;
  username: string;
  active: boolean;
};
export type Entry = {
  id: string;
  name: string;
  body: string;
  created_at: string;
  manager: boolean;
};
export type Result = {
  name?: string;
  members?: Member[];
  entries?: Entry[];
  more?: boolean;
  data?: Snapshot;
  published?: string;
};

export function snapshot(
  a: Analysis,
  plan: Address[],
  loaded: string,
): Snapshot {
  const warehouses = new Set(a.positions.map((p) => p.warehouse));
  if (warehouses.size !== 1 || !plan.some((p) => warehouses.has(p.warehouse)))
    throw Error('Yalnızca tam Düzce ZLX raporunu paylaşın.');
  return {
    loaded,
    addresses: [
      ...emptyAddresses(a, plan, true),
      ...a.filled.filter((p) => p.active && p.quantity > 0 && p.quantity <= 5),
    ].map((p) => [p.address, p.quantity]),
    plans: a.plans.map((p) => [
      p.source,
      p.target,
      p.moved,
      p.targetReportStock,
      p.sku,
      p.name,
    ]),
  };
}
export function validSnapshot(s: Snapshot) {
  const text = (x: unknown) => typeof x === 'string' && x.length <= 1000;
  const count = (x: unknown) => Number.isSafeInteger(x) && Number(x) >= 0;
  return (
    s &&
    typeof s.loaded === 'string' &&
    Number.isFinite(Date.parse(s.loaded)) &&
    Array.isArray(s.addresses) &&
    Array.isArray(s.plans) &&
    s.addresses.every(
      (r) =>
        Array.isArray(r) &&
        r.length === 2 &&
        text(r[0]) &&
        count(r[1]) &&
        r[1] <= 5,
    ) &&
    s.plans.every(
      (r) =>
        Array.isArray(r) &&
        r.length === 6 &&
        text(r[0]) &&
        text(r[1]) &&
        count(r[2]) &&
        count(r[3]) &&
        text(r[4]) &&
        text(r[5]),
    )
  );
}
export const group = (address: string) => rackOf(address) || 'Diğer';
export function matches(address: string, floor: string, rack: string) {
  return (
    (!floor || floorOf(address) === floor) && (!rack || group(address) === rack)
  );
}
