import { rackOf, type Plan } from './types';

export const transferColumns = [
  { key: 'source', label: 'Kaynak adres' },
  { key: 'moved', label: 'Ürün adedi' },
  { key: 'target', label: 'Hedef adres' },
  { key: 'targetReportStock', label: 'Hedefteki ürün adedi' },
  { key: 'sku', label: 'SKU' },
  { key: 'name', label: 'Ürün' },
] as const;

export function staffRows(plans: Plan[]) {
  return plans.map(plan => Object.fromEntries(transferColumns.map(c => [c.label, plan[c.key]])));
}

// Match either end of a transfer without changing the original address text.
export function matchesAddressGroup(plan: Plan, group: string) {
  return !group || [plan.source, plan.target].some(address => rackOf(address) === group);
}
