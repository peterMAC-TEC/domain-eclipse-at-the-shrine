// Vercel Function: POST /api/scores submits a finished run's score, GET /api/scores returns the top list (see server/scores.js).
// SUPABASE_URL and SUPABASE_KEY are read from the server environment only; they are never sent to the browser.
import { submitScore, topScores, allowScore } from '../server/scores.js';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function POST(request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  let sameSite = true;
  try { sameSite = !origin || !host || new URL(origin).host === host; } catch { sameSite = false; }
  if (!sameSite) return json(403, { ok: false, error: 'forbidden' });
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (!allowScore(ip)) return json(429, { ok: false, error: 'slow down' });
  const text = await request.text();
  if (text.length > 1000) return json(413, { ok: false, error: 'too large' });
  let body;
  try { body = JSON.parse(text); } catch { return json(400, { ok: false, error: 'bad json' }); }
  const r = await submitScore(body, process.env);
  return json(r.status, r.body);
}

export async function GET() {
  const r = await topScores(process.env);
  return json(r.status, r.body);
}
