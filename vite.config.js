import { defineConfig, loadEnv } from 'vite';
import { plan } from './server/tactician.js';
import { track } from './server/progress.js';
import { submitScore, topScores, allowScore } from './server/scores.js';

// In `npm run dev` there is no Vercel, so serve /api/boss-plan from the same module the Vercel Function uses.
// Keys come from .env.local (OPENROUTER_API_KEY, no VITE_ prefix), so they stay on this machine's server side.
// a page on another site can POST to 127.0.0.1 while the dev server runs: only the game's own origin may call the API
function sameSite(req) {
  const o = req.headers.origin;
  try { return !o || new URL(o).host === req.headers.host; } catch { return false; }
}
function tacticianDev(env) {
  return {
    name: 'tactician-dev',
    configureServer(server) {
      server.middlewares.use('/api/boss-plan', async (req, res) => {
        const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        if (req.method === 'GET') return send(200, { ok: true, online: !!env.OPENROUTER_API_KEY });
        if (req.method !== 'POST') return send(405, { ok: false });
        if (!sameSite(req)) return send(403, { ok: false, error: 'forbidden' }); // other sites must not spend the local key
        let text = '';
        for await (const chunk of req) { text += chunk; if (text.length > 4000) return send(413, { ok: false }); }
        let body;
        try { body = JSON.parse(text); } catch { return send(400, { ok: false, error: 'bad json' }); }
        const r = await plan(body, env);
        send(r.status, r.body);
      });
      server.middlewares.use('/api/track', async (req, res) => {
        const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        if (req.method === 'GET') return send(200, { ok: true, online: !!(env.SUPABASE_URL && env.SUPABASE_KEY) });
        if (req.method !== 'POST') return send(405, { ok: false });
        if (!sameSite(req)) return send(403, { ok: false, error: 'forbidden' });
        let text = '';
        for await (const chunk of req) { text += chunk; if (text.length > 4000) return send(413, { ok: false }); }
        let body;
        try { body = JSON.parse(text); } catch { return send(400, { ok: false, error: 'bad json' }); }
        const r = await track(body, env);
        send(r.status, r.body);
      });
      server.middlewares.use('/api/scores', async (req, res) => {
        const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        if (req.method === 'GET') { const r = await topScores(env); return send(r.status, r.body); }
        if (req.method !== 'POST') return send(405, { ok: false });
        if (!sameSite(req)) return send(403, { ok: false, error: 'forbidden' });
        if (!allowScore(req.socket?.remoteAddress || 'local')) return send(429, { ok: false, error: 'slow down' });
        let text = '';
        for await (const chunk of req) { text += chunk; if (text.length > 1000) return send(413, { ok: false }); }
        let body;
        try { body = JSON.parse(text); } catch { return send(400, { ok: false, error: 'bad json' }); }
        const r = await submitScore(body, env);
        send(r.status, r.body);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ''); // server-side only: never passed to client code
  return { build: { chunkSizeWarningLimit: 700, rollupOptions: { output: { manualChunks(id) { if (id.includes('node_modules/three')) return 'three'; } } } }, plugins: [tacticianDev({ OPENROUTER_API_KEY: env.OPENROUTER_API_KEY, OPENROUTER_MODEL: env.OPENROUTER_MODEL, SUPABASE_URL: env.SUPABASE_URL, SUPABASE_KEY: env.SUPABASE_KEY })] };
});
