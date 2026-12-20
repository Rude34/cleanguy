import type { NextRequest } from 'next/server';
import { handle } from '@/lib/warehouse/nakil-route';
export function POST(req: NextRequest) {
  return handle(req, false);
}
