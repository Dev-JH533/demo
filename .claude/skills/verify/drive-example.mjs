// Drives the todo app in headless Chrome over the DevTools Protocol (CDP).
// The scenario below verifies the "clear completed" button and the secondary-button CSS.
// Usage: node drive-example.mjs <chrome.exe> <index.html> <outDir>
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const [chromePath, htmlPath, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const profile = mkdtempSync(join(outDir, 'profile-'));
const url = pathToFileURL(htmlPath).href;
const TIMEOUT = 10000;

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Rejects if `p` does not settle within `ms`, so no wait can hang the run.
function withTimeout(p, ms, what) {
  let timer;
  const t = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`timeout after ${ms}ms: ${what}`)), ms); });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}
// Polls `fn` until it returns a truthy value; throws after `ms`.
async function waitFor(fn, what, ms = TIMEOUT) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v; } catch { /* not ready yet */ }
    await sleep(200);
  }
  throw new Error(`timeout after ${ms}ms: ${what}`);
}

// Port 0 lets Chrome pick a free port and write it to <profile>/DevToolsActivePort,
// so a leftover Chrome from an earlier run can never be attached to by mistake.
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', 'about:blank'], { stdio: 'ignore' });
chrome.on('error', e => console.error(`chrome failed to start: ${e.message}`));

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await withTimeout(new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', () => rej(new Error('websocket error')), { once: true });
  }), TIMEOUT, 'websocket open');
  let id = 1, loaded = null; const pending = new Map(); const errors = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
    if (m.method === 'Page.loadEventFired' && loaded) { loaded(); loaded = null; }
  });
  ws.addEventListener('close', () => { for (const cb of pending.values()) cb({ error: { message: 'websocket closed' } }); pending.clear(); });
  const send = (method, params = {}) => withTimeout(new Promise((res, rej) => {
    const i = id++; pending.set(i, m => m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result));
    ws.send(JSON.stringify({ id: i, method, params }));
  }), TIMEOUT, method);
  // Throws when the page-side expression throws, so a broken step fails loudly instead of yielding undefined.
  const ev = async e => {
    const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(`evaluate failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\n  in: ${e.slice(0, 120)}`);
    return r.result.value;
  };
  const load = async fn => { const p = new Promise(r => { loaded = r; }); await fn(); await withTimeout(p, TIMEOUT, 'page load'); await sleep(100); };
  const center = async sel => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const mouse = (type, { x, y }, clickCount = 1) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount });
  const away = () => mouse('mouseMoved', { x: 3, y: 3 });
  const click = async (sel, n = 1) => { const p = await center(sel); await mouse('mouseMoved', p); for (let k = 1; k <= n; k++) { await mouse('mousePressed', p, k); await mouse('mouseReleased', p, k); } await sleep(60); await away(); };
  const key = async (k, code, vk, text) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, text }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await sleep(40); };
  const add = async text => { await click('#todo-input'); if (text) await send('Input.insertText', { text }); await key('Enter', 'Enter', 13, '\r'); };
  const shot = async name => writeFileSync(join(outDir, name), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const state = () => ev(`({ items: [...document.querySelectorAll('#todo-list li')].map(li => (li.classList.contains('done') ? '[x] ' : '[ ] ') + li.querySelector('span').textContent).join(' | '),
    remaining: document.getElementById('remaining').textContent, clearDisabled: document.getElementById('clear-done-btn').disabled,
    stored: JSON.parse(localStorage.getItem('todos') || '[]').map(t => (t.done ? 'x:' : '') + t.text).join(',') })`);
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 600, height: 520, deviceScaleFactor: 1, mobile: false });
  return { ws, send, ev, load, click, mouse, away, key, add, shot, state, errors, center };
}

const log = (n, label, v) => console.log(`${n}. ${label}\n   ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const css = (p, sel, prop) => p.ev(`getComputedStyle(document.querySelector('${sel}')).${prop}`);
let A, B;

try {
  const port = await waitFor(() => readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(), 'DevToolsActivePort');
  const base = `http://127.0.0.1:${port}`;
  const target = await waitFor(async () => (await (await fetch(`${base}/json/list`)).json()).find(t => t.type === 'page'), 'page target');
  A = await connect(target.webSocketDebuggerUrl);

  await A.load(() => A.send('Page.navigate', { url }));
  await A.ev('localStorage.clear()');
  await A.load(() => A.send('Page.reload'));
  await A.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(e => console.log('perm:', e.message));

  log(1, 'empty list', await A.state());
  await A.mouse('mouseMoved', await A.center('#copy-btn'));
  const copyHover = await css(A, '#copy-btn', 'backgroundColor');
  await A.away();
  log(2, 'copy idle -> hover bg', [await css(A, '#copy-btn', 'backgroundColor'), copyHover]);
  await A.mouse('mouseMoved', await A.center('#clear-done-btn'));
  log(3, 'disabled clear: bg on hover, opacity, pointer-events, element under cursor', [await css(A, '#clear-done-btn', 'backgroundColor'), await css(A, '#clear-done-btn', 'opacity'), await css(A, '#clear-done-btn', 'pointerEvents'),
    await A.ev(`(() => { const r = document.getElementById('clear-done-btn').getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); return e.tagName + '.' + e.className; })()`)]);
  await A.away();
  await A.shot('1-empty.png');

  for (const t of ['우유 사기', '보고서 쓰기', '운동하기', '책 읽기']) await A.add(t);
  log(4, 'added 4, none done', await A.state());
  await A.click('#clear-done-btn');
  log(5, 'PROBE click disabled clear', await A.state());

  await A.click('#todo-list li:nth-child(2) input');
  log(6, 'check #2', await A.state());
  await A.click('#todo-list li:nth-child(2) input');
  log(7, 'PROBE uncheck #2 again', await A.state());

  await A.click('#todo-list li:nth-child(1) input');
  await A.click('#todo-list li:nth-child(3) input');
  await A.shot('2-checked.png');
  log(8, 'check #1 and #3', await A.state());
  await A.click('#clear-done-btn', 2);
  log(9, 'double-click clear', await A.state());
  await A.shot('3-cleared.png');

  await A.click('#todo-list li:nth-child(1) input');
  await A.click('#todo-list li:nth-child(1) .delete');
  log(10, 'PROBE check then delete the only done item via X', await A.state());

  await A.click('#todo-list li:nth-child(1) input');
  log(11, 'PROBE all done', await A.state());
  await A.ev(`document.getElementById('clear-done-btn').focus()`);
  await A.key('Enter', 'Enter', 13, '\r');
  log(12, 'PROBE keyboard Enter on focused clear -> list empty', await A.state());
  log(13, 'focus after button becomes disabled', await A.ev('document.activeElement.tagName + "#" + document.activeElement.id'));

  await A.add('   ');
  log(14, 'PROBE whitespace-only input', await A.state());

  for (const t of ['A', 'B']) await A.add(t);
  await A.click('#copy-btn');
  const copyLabel = await A.ev(`document.getElementById('copy-btn').textContent`);
  const clip = await A.ev(`navigator.clipboard.readText().catch(e => 'readText failed: ' + e.message)`);
  log(15, 'copy button after class rename: label, clipboard', [copyLabel, clip]);

  // Two tabs: stale tab B overwrites what tab A cleared.
  // B opens on about:blank first, then navigates, so we wait for its real load event.
  await A.click('#todo-list li:nth-child(1) input');
  const created = await (await fetch(`${base}/json/new?about:blank`, { method: 'PUT' })).json();
  B = await connect(created.webSocketDebuggerUrl);
  await B.load(() => B.send('Page.navigate', { url }));
  log(16, 'tab B opened (A done, B not done)', await B.state());
  await A.click('#clear-done-btn');
  log(17, 'tab A clears completed', await A.state());
  await B.add('C');
  log(18, 'PROBE stale tab B adds item', await B.state());
  await A.load(() => A.send('Page.reload'));
  log(19, 'tab A after reload', await A.state());
  log(20, 'console errors A / B', [A.errors, B.errors]);
} catch (e) {
  console.error(`VERIFY RUN FAILED: ${e.message}`);
  process.exitCode = 1;
} finally {
  for (const p of [A, B]) p?.ws.close();
  chrome.kill();
}
