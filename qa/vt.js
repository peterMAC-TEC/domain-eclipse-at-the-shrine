(() => {
  if (window.__vt) return;
  const oTO = window.setTimeout.bind(window), oSI = window.setInterval.bind(window), oCI = window.clearInterval.bind(window);
  const P = performance.now.bind(performance);
  const vt = { now: 0, id: 1e6, list: new Map(), base: P(), pump: null };
  window.__vt = vt;
  window.setTimeout = (f, ms = 0, ...a) => { if (typeof f !== 'function') return oTO(f, ms); const id = vt.id++; vt.list.set(id, { f, at: vt.now + Math.max(0, +ms || 0), a, iv: 0 }); return id; };
  window.setInterval = (f, ms = 0, ...a) => { if (typeof f !== 'function') return oSI(f, ms); const id = vt.id++; const iv = Math.max(1, +ms || 1); vt.list.set(id, { f, at: vt.now + iv, a, iv }); return id; };
  window.clearTimeout = window.clearInterval = (id) => { vt.list.delete(id); };
  performance.now = () => vt.base + vt.now;
  vt.advance = (ms) => {
    const end = vt.now + ms;
    for (let guard = 0; guard < 10000; guard++) {
      let best = null, bid = 0;
      for (const [id, t] of vt.list) if (t.at <= end && (!best || t.at < best.at)) { best = t; bid = id; }
      if (!best) break;
      vt.now = Math.max(vt.now, best.at);
      if (best.iv) best.at += best.iv; else vt.list.delete(bid);
      try { best.f(...best.a); } catch (e) { console.error('vt timer', e); }
    }
    vt.now = end;
  };
  vt.startPump = () => { let l = P(); vt.pump = oSI(() => { const n = P(); vt.advance(n - l); l = n; }, 10); };
  vt.stopPump = () => { oCI(vt.pump); vt.pump = null; };
  vt.startPump();
})();
