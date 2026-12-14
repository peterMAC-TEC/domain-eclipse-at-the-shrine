// Dev-only (never built): samples the rendered frame at the enemy's body every frame while a bot fights, and
// reports runs of frames where the enemy is hidden, off-screen, or washed out by effects.
// In the dev server console:  const { probe } = await import('/tests/visibility-probe.js'); await probe('rival')
export async function probe(from, n = 40, { sealed = false, capture = false } = {}) {
  const { stage, game: g } = window.__domain;
  const gl = stage.renderer.getContext();
  const tel = [], ev = [], caps = [];
  const orig = stage.post.__orig || (stage.post.__orig = stage.post.render.bind(stage.post));
  const on0 = stage.__on0 || (stage.__on0 = stage.on.bind(stage));
  stage.on = (type, payload, game) => { ev.push([g.t, type]); return on0(type, payload, game); };
  let recording = false;
  stage.post.render = () => {
    orig();
    const f = stage.foe;
    if (!recording || !f || g.status !== 'fight') return;
    const p = stage.foePos.clone(); p.y += 1.6;
    const ndc = p.clone().project(stage.camera);
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const px = [];
    for (const [dx, dy] of [[0, 0], [0, 0.12], [0, -0.12], [0.06, 0], [-0.06, 0]]) {
      const x = Math.round(((ndc.x + dx + 1) / 2) * W), y = Math.round(((ndc.y + dy + 1) / 2) * H);
      const b = new Uint8Array(4);
      if (x >= 0 && y >= 0 && x < W && y < H) gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
      px.push([b[0], b[1], b[2]]);
    }
    const row = { t: g.t, vis: f.group.visible, nx: ndc.x, ny: ndc.y, px };
    tel.push(row);
    if (capture && caps.length < 6 && tel.length > 30 && washed(row, tel)) caps.push({ t: g.t, url: stage.renderer.domElement.toDataURL('image/jpeg', 0.6) });
  };
  const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  let base = null;
  const dev = (r) => r.px.filter((c, i) => Math.abs(c[0] - base[i][0]) + Math.abs(c[1] - base[i][1]) + Math.abs(c[2] - base[i][2]) > 240).length;
  function washed(r, T) {
    if (!base || T.length % 30 === 0) base = [0, 1, 2, 3, 4].map((i) => [0, 1, 2].map((c) => med(T.map((q) => q.px[i][c]))));
    return dev(r) >= 4;
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.__domain.begin({ from, sealed });
  const t0 = performance.now();
  while (!(g.status === 'fight' && g.chapter.id === from && !((g.introUntil || 0) > g.t)) && performance.now() - t0 < 30000) await wait(200);
  recording = true;
  for (let i = 0; i < n && g.chapter.id === from; i++) {
    await wait(420);
    if (g.status !== 'fight') continue;
    const tg = g.telegraph;
    g.cast(tg && tg.end - g.t < 0.4 && i % 3 ? 'guard' : ['red', 'slash', 'blue', 'red'][i % 4]);
    g.hp = Math.max(g.hp, 60);
  }
  recording = false;
  stage.post.render = orig; stage.on = on0;
  base = [0, 1, 2, 3, 4].map((i) => [0, 1, 2].map((c) => med(tel.map((q) => q.px[i][c]))));
  const runs = [];
  for (const r of tel) {
    const off = Math.abs(r.nx) > 0.95 || Math.abs(r.ny) > 0.95;
    const bad = !r.vis ? 'hidden' : off ? 'offscreen' : dev(r) >= 4 ? 'washed' : null;
    if (!bad) continue;
    const last = runs.at(-1);
    if (last && last.why === bad && r.t - last.t1 < 0.15) { last.t1 = r.t; last.n++; } else runs.push({ why: bad, t0: r.t, t1: r.t, n: 1 });
  }
  const real = runs.filter((x) => x.n >= 3).map((x) => ({ ...x, t0: +x.t0.toFixed(2), t1: +x.t1.toFixed(2), ev: ev.filter((e) => e[0] > x.t0 - 0.6 && e[0] <= x.t1).map((e) => e[1]).slice(-6) }));
  const badFrames = real.reduce((s, x) => s + x.n, 0);
  return { from, frames: tel.length, badFrames, pct: +((100 * badFrames) / Math.max(1, tel.length)).toFixed(1), runs: real, caps };
}
