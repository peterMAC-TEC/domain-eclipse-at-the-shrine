import { defineConfig, loadEnv } from 'vite';
import { plan } from './server/tactician.js';

// In `npm run dev` there is no Vercel, so serve /api/boss-plan from the same module the Vercel Function uses.
// Keys come from .env.local (OPENROUTER_API_KEY, no VITE_ prefix), so they stay on this machine's server side.
function tacticianDev(env) {
  return {
    name: 'tactician-dev',
    configureServer(server) {
      server.middlewares.use('/api/boss-plan', async (req, res) => {
        const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        if (req.method === 'GET') return send(200, { ok: true, online: !!env.OPENROUTER_API_KEY });
        if (req.method !== 'POST') return send(405, { ok: false });
        let text = '';
        for await (const chunk of req) { text += chunk; if (text.length > 4000) return send(413, { ok: false }); }
        let body;
        try { body = JSON.parse(text); } catch { return send(400, { ok: false, error: 'bad json' }); }
        const r = await plan(body, env);
        send(r.status, r.body);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ''); // server-side only: never passed to client code
  return { plugins: [tacticianDev({ OPENROUTER_API_KEY: env.OPENROUTER_API_KEY, OPENROUTER_MODEL: env.OPENROUTER_MODEL })] };
});
