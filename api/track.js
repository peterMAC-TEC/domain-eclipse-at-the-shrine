// Vercel Function: POST /api/track → records one anonymous gameplay event in Supabase (see server/progress.js).
// SUPABASE_URL and SUPABASE_KEY are read from the server environment only; they are never sent to the browser.
import { track, allowTrack } from '../server/progress.js';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function POST(request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  let sameSite = true;
  try { sameSite = !origin || !host || new URL(origin).host === host; } catch { sameSite = false; } // 'null' or garbage Origin
  if (!sameSite) return json(403, { ok: false, error: 'forbidden' });
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (!allowTrack(ip)) return json(429, { ok: false, error: 'slow down' });
  const text = await request.text();
  if (text.length > 4000) return json(413, { ok: false, error: 'too large' });
  let body;
  try { body = JSON.parse(text); } catch { return json(400, { ok: false, error: 'bad json' }); }
  const r = await track(body, process.env);
  return json(r.status, r.body);
}

export function GET() {
  return json(200, { ok: true, online: !!(process.env.SUPABASE_URL && process.env.SUPABASE_KEY) });
}
