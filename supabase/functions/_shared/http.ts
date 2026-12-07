// Shared helpers for Ferrytale Edge Functions.
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '*').split(',').map((s) => s.trim());

export function cors(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const allow = ALLOWED_ORIGINS.includes('*') ? '*' : ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]!;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Service-role client (bypasses RLS). Only ever used server-side. */
export const admin = (): SupabaseClient =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

/** The signed-in player (anonymous players count) from the request's JWT. */
export async function playerOf(req: Request, db: SupabaseClient): Promise<User> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Sign in first.');
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Your session expired. Reopen the game.');
  return data.user;
}

/** Max `limit` rows in `table` for this player within the last `seconds`. */
export async function rateLimit(db: SupabaseClient, table: string, userId: string, limit: number, seconds: number): Promise<void> {
  const since = new Date(Date.now() - seconds * 1000).toISOString();
  const { count, error } = await db.from(table).select('*', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since);
  if (error) throw new HttpError(500, error.message);
  if ((count ?? 0) >= limit) throw new HttpError(429, 'Slow down a little, captain.');
}

export function handler(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
    if (req.method !== 'POST') return json(req, { error: 'POST only' }, 405);
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
      console.error(e);
      return json(req, { error: 'Something went wrong on our side.' }, 500);
    }
  };
}

/** Light structural checks on a submitted move list. */
export function parseMoves(raw: unknown): { boatId: string; passengers: string[]; from: string; to: string }[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 300) throw new HttpError(400, 'Bad move list.');
  return raw.map((m) => {
    const x = m as Record<string, unknown>;
    if (typeof x.boatId !== 'string' || typeof x.from !== 'string' || typeof x.to !== 'string' || !Array.isArray(x.passengers) || x.passengers.length > 12 || !x.passengers.every((p) => typeof p === 'string')) {
      throw new HttpError(400, 'Bad move.');
    }
    return { boatId: x.boatId, passengers: x.passengers as string[], from: x.from, to: x.to };
  });
}

export const int = (v: unknown, lo: number, hi: number, what: string): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) throw new HttpError(400, `Bad ${what}.`);
  return v;
};

/** No crossing can be faster than this, even with reduced motion. */
export const MIN_MS_PER_MOVE = 600;
