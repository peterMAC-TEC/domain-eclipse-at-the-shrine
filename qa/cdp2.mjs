// Dev-only: drive a local headless Chrome/Edge over the DevTools protocol (no extra packages; Node 24 has WebSocket).
// Headless pages are not throttled the way a hidden browser pane is, so real-time play tests run at full speed.
//   import { launch } from './cdp.mjs'; const b = await launch({ url, width, height }); await b.eval('1+1'); await b.shot('x.png'); await b.close();
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BROWSERS = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ url, width = 1280, height = 800, touch = false, port = 9333 + Math.floor(Math.random() * 400), camera = 'none', exe = BROWSERS[0] } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'domain-qa-'));
  const args = [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`,
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check', ...(process.env.QA_GPU ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader']),
  ];
  // camera: 'fake' = a synthetic webcam that is allowed; 'denied' = permission refused; 'none' = untouched
  if (camera === 'fake') args.push('--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream');
  if (camera === 'denied') args.push('--use-fake-device-for-media-stream', '--deny-permission-prompts');
  const proc = spawn(exe, [...args, 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (targets.length) break; } catch { /* starting */ } await sleep(250); }
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pending = new Map(); const logs = []; const net = []; const reqs = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const { r, j } = pending.get(d.id); pending.delete(d.id); d.error ? j(new Error(d.error.message)) : r(d.result); }
    else if (d.method === 'Network.requestWillBeSent') reqs.set(d.params.requestId, d.params.request.url);
    else if (d.method === 'Network.responseReceived' && d.params.response.status >= 400) net.push('HTTP ' + d.params.response.status + ' ' + d.params.response.url);
    else if (d.method === 'Network.loadingFailed' && !d.params.canceled) net.push('FAILED ' + (reqs.get(d.params.requestId) || d.params.requestId) + ' ' + d.params.errorText);
    else if (d.method === 'Log.entryAdded' && ['error', 'warning'].includes(d.params.entry.level)) logs.push('LOG-' + d.params.entry.level.toUpperCase() + ' ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
    else if (d.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
    else if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(d.params.type)) logs.push(d.params.type.toUpperCase() + ' ' + d.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  };
  const send = (method, params = {}) => new Promise((r, j) => { const i = ++id; pending.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (url) { await send('Page.navigate', { url }); await sleep(1500); }
  const api = {
    send, logs, net, proc,
    async eval(expression, { timeout = 600000 } = {}) {
      const res = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }), sleep(timeout).then(() => { throw new Error('eval timeout'); })]);
      if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
      return res.result.value;
    },
    async shot(path) { const { data } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path, Buffer.from(data, 'base64')); return path; },
    async size(w, h, mobile = touch) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); },
    async close() { try { ws.close(); } catch { /* */ } proc.kill(); await sleep(400); try { rmSync(profile, { recursive: true, force: true }); } catch { /* locked */ } },
  };
  return api;
}
