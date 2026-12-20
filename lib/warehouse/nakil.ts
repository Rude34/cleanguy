import { buildPlans } from './analysis';
import { DEFAULT_SETTINGS, type Plan } from './types';
import { directions, compatibleStorage, type MergeMode } from './merge-mode';
import { emptyAddresses } from './availability';
import { floorOf, rackOf, type Analysis, type Address } from './types';

export type Snapshot = {
  alternatives?: Partial<Record<MergeMode, Snapshot['plans']>>;
  loaded: string;
  fullStock?: boolean;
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
  mine: boolean;
  unread?: boolean;
};
export type Completion = {
  source: string;
  sku: string;
  quantity: number;
  target: string;
  name: string;
  completed: string;
  mine: boolean;
};
export function taskKey(source: string, sku: string, quantity: number) {
  return JSON.stringify([source, sku, quantity]);
}
export type Result = {
  completions?: Completion[];
  revision?: string;

  name?: string;
  members?: Member[];
  entries?: Entry[];
  more?: boolean;
  unread?: number;
  contacts?: {
    id: string;
    name: string;
    latest?: string;
    unread: number;
    preview?: string;
  }[];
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
  const occupied = new Map(a.filled.map((p) => [p.key, p]));
  const alternatives: Snapshot['alternatives'] = {};
  for (const mergeMode of Object.keys(directions) as MergeMode[]) {
    if (mergeMode === 'all') continue;
    const { plans } = buildPlans(a.positions, occupied, {
      ...DEFAULT_SETTINGS,
      mergeMode,
    });
    alternatives[mergeMode] = plans.map(compact);
  }
  return {
    alternatives,
    loaded,
    fullStock: true,
    addresses: [
      ...emptyAddresses(a, plan, true),
      ...a.filled.filter((p) => p.active && p.quantity > 0),
    ].map((p) => [p.address, p.quantity]),
    plans: a.plans.map(compact),
  };
}
function compact(p: Plan): Snapshot['plans'][number] {
  return [p.source, p.target, p.moved, p.targetReportStock, p.sku, p.name];
}
export function mobilePlans(data: Snapshot, mode: MergeMode) {
  if (mode === 'all') return data.plans;
  return (
    data.alternatives?.[mode] ??
    data.plans.filter((r) => compatibleStorage(r[0], r[1], mode))
  );
}
export function lowStock(quantity: number, max: number) {
  return Number.isSafeInteger(max) && quantity > 0 && quantity <= max;
}
export function validSnapshot(s: Snapshot) {
  const text = (x: unknown) => typeof x === 'string' && x.length <= 1000;
  const count = (x: unknown) => Number.isSafeInteger(x) && Number(x) >= 0;
  return (
    s &&
    typeof s.loaded === 'string' &&
    Number.isFinite(Date.parse(s.loaded)) &&
    (s.fullStock === undefined || typeof s.fullStock === 'boolean') &&
    Array.isArray(s.addresses) &&
    Array.isArray(s.plans) &&
    s.addresses.every(
      (r) => Array.isArray(r) && r.length === 2 && text(r[0]) && count(r[1]),
    ) &&
    (!s.alternatives ||
      (typeof s.alternatives === 'object' &&
        !Array.isArray(s.alternatives) &&
        Object.entries(s.alternatives).every(
          ([k, v]) => Object.hasOwn(directions, k) && Array.isArray(v),
        ))) &&
    [s.plans, ...Object.values(s.alternatives ?? {})].every((rows) =>
      rows.every(
        (r) =>
          Array.isArray(r) &&
          r.length === 6 &&
          text(r[0]) &&
          text(r[1]) &&
          count(r[2]) &&
          count(r[3]) &&
          text(r[4]) &&
          text(r[5]),
      ),
    )
  );
}
export const group = (address: string) => rackOf(address) || 'Diğer';
export function matches(address: string, floor: string, rack: string) {
  return (
    (!floor || floorOf(address) === floor) && (!rack || group(address) === rack)
  );
}
