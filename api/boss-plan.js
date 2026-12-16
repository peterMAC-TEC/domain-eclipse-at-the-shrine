// Vercel Function: POST /api/boss-plan → a battle plan for the current boss phase (see server/tactician.js).
// The OpenRouter key is read from the server environment only (OPENROUTER_API_KEY); it is never sent to the browser.
import { plan, allow } from '../server/tactician.js';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function POST(request) {
  // same-site callers only (the game itself); blocks other sites from spending the key
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  let sameSite = true;
  try { sameSite = !origin || !host || new URL(origin).host === host; } catch { sameSite = false; } // 'null' or garbage Origin
  if (!sameSite) return json(403, { ok: false, error: 'forbidden' });
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (!allow(ip)) return json(429, { ok: false, error: 'slow down' });
  const text = await request.text();
  if (text.length > 4000) return json(413, { ok: false, error: 'too large' });
  let body;
  try { body = JSON.parse(text); } catch { return json(400, { ok: false, error: 'bad json' }); }
  const r = await plan(body, process.env);
  return json(r.status, r.body);
}

export function GET() {
  return json(200, { ok: true, online: !!process.env.OPENROUTER_API_KEY });
}
