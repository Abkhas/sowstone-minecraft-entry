// A tiny Chrome DevTools Protocol driver for play-testing SOWSTONE and taking
// its screenshots. Not part of the game: nothing in game/ refers to it.
//   node tools/shot.mjs --url "http://localhost:8080/?shot=play&seed=7" --out screenshots/3-play.jpg
//   node tools/shot.mjs --url "http://localhost:8080/" --check
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;

const args = process.argv.slice(2);
const arg = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const url = arg('url', 'http://localhost:8080/');
const out = arg('out');
const check = args.includes('--check');
const test = args.includes('--test');
const waitMs = Number(arg('wait', '2500'));

const profile = mkdtempSync(join(tmpdir(), 'sowstone-chrome-'));
const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--hide-scrollbars',
  '--mute-audio',
  '--enable-unsafe-swiftshader',
  '--use-angle=swiftshader',
  '--window-size=1280,720',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-features=CalculateNativeWinOcclusion',
  '--autoplay-policy=no-user-gesture-required',
  '--force-device-scale-factor=1',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target = null;
const deadline = Date.now() + 20000;
while (Date.now() < deadline && !target) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    target = list.find((t) => t.type === 'page') ?? null;
  } catch { /* not up yet */ }
  if (!target) await sleep(200);
}
if (!target) {
  chrome.kill();
  throw new Error('Chrome did not expose a page target');
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let nextId = 1;
const pending = new Map();
const problems = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? null)})`));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    problems.push(`exception: ${d.exception?.description ?? d.text}`);
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    problems.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`);
  }
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    problems.push(`log: ${msg.params.entry.text}`);
  }
});

const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
  setTimeout(() => {
    if (pending.has(id)) {
      pending.delete(id);
      reject(new Error(`${method}: timed out`));
    }
  }, 30000);
});

const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' ' + (res.exceptionDetails.exception?.description ?? ''));
  return res.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.bringToFront');
await send('Page.navigate', { url });

let ready = false;
const readyDeadline = Date.now() + 25000;
while (Date.now() < readyDeadline) {
  try {
    ready = await evaluate("document.readyState === 'complete' && !!window.__sowstone");
  } catch { /* mid-navigation */ }
  if (ready) break;
  await sleep(200);
}
if (!ready) problems.push('the page never finished booting');

const press = async (code, key, vk) => {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk });
};

if (test) {
  await sleep(500);
  const boot = await evaluate("JSON.stringify({state: __sowstone.state, hud: !document.getElementById('hud').hidden, title: !document.getElementById('title').hidden, sites: __sowstone.world.sites.length})");
  console.log('boot:     ', boot);

  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 400, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 400, button: 'left', clickCount: 1 });
  await sleep(400);
  console.log('started:  ', await evaluate("JSON.stringify({state: __sowstone.state, hud: !document.getElementById('hud').hidden, title: !document.getElementById('title').hidden})"));

  // Mine and place through the real actions, then bloom all five shrines.
  console.log('mine/place:', await evaluate(`(() => {
    const g = __sowstone;
    const x = Math.floor(g.player.pos[0]) + 2;
    const z = Math.floor(g.player.pos[2]);
    const y = g.world.surface(x, z);
    g.highlight = { x, y, z, nx: 0, ny: 1, nz: 0 };
    const before = Object.values(g.carried).reduce((a, b) => a + b, 0);
    g.mineOnce();
    const mined = g.mined;
    g.highlight = { x, y: g.world.surface(x, z), z, nx: 0, ny: 1, nz: 0 };
    g.selected = 2;
    const planks = g.carried[8];
    g.placeOnce();
    return JSON.stringify({ mined, before, after: Object.values(g.carried).reduce((a, b) => a + b, 0), planksLeft: g.carried[8], planksBefore: planks });
  })()`));

  console.log('bloom:    ', await evaluate(`(() => {
    const g = __sowstone;
    g.seeds = 5;
    for (const s of g.bloom.ordered()) {
      g.player.pos = [s.pos[0], s.pos[1] + 0.1, s.pos[2]];
      g.plantSeed();
    }
    g.time += 2;
    return JSON.stringify({ count: g.bloom.count, planted: g.bloom.planted, seeds: g.seeds });
  })()`));
  await sleep(1200);
  console.log('win:      ', await evaluate("JSON.stringify({state: __sowstone.state, end: document.getElementById('end').classList.contains('show'), lose: document.getElementById('end').classList.contains('lose'), plantedText: document.getElementById('endSeeds').textContent, title: document.getElementById('endTitle').textContent})"));

  await press('KeyR', 'r', 82);
  await sleep(1200);
  console.log('restart:  ', await evaluate("JSON.stringify({state: __sowstone.state, seed: __sowstone.seed, blooms: __sowstone.bloom.count, end: document.getElementById('end').classList.contains('show'), time: Math.round(__sowstone.timeLeft)})"));

  await evaluate('__sowstone.timeLeft = 0.005');
  await sleep(800);
  console.log('lose:     ', await evaluate("JSON.stringify({state: __sowstone.state, end: document.getElementById('end').classList.contains('show'), lose: document.getElementById('end').classList.contains('lose'), title: document.getElementById('endTitle').textContent})"));
} else if (check) {
  await sleep(400);
  const before = await evaluate("JSON.stringify({state: __sowstone.state, pos: __sowstone.player.pos, time: __sowstone.timeLeft})");
  // Enter the island with a real trusted click and walk forward for a moment.
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 400, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 400, button: 'left', clickCount: 1 });
  await sleep(250);
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  await sleep(1200);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  await sleep(250);
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69 });
  await sleep(200);
  const after = await evaluate(`JSON.stringify({
    state: __sowstone.state,
    pos: __sowstone.player.pos,
    yaw: __sowstone.player.yaw,
    onGround: __sowstone.player.onGround,
    time: __sowstone.timeLeft,
    fps: __sowstone.frames,
    sites: __sowstone.world.sites.length,
    chunks: __sowstone.renderer.chunks.size,
    highlight: __sowstone.highlight,
    hud: !document.getElementById('hud').hidden,
    err: window.__sowstoneError ?? null
  })`);
  console.log('before:', before);
  console.log('after: ', after);
} else {
  // Wait for the staged scene to have drawn its first frames.
  const shotDeadline = Date.now() + 20000;
  let shotReady = false;
  while (Date.now() < shotDeadline) {
    try {
      shotReady = await evaluate('window.__shotReady === true');
    } catch { /* still drawing */ }
    if (shotReady) break;
    await sleep(150);
  }
  if (!shotReady) problems.push('window.__shotReady never arrived');
  await sleep(waitMs);
}

const info = await evaluate(`(() => {
  const g = window.__sowstone;
  if (!g) return null;
  const gl = g.renderer.gl;
  return {
    state: g.state,
    seed: g.seed,
    pos: g.player.pos.map((n) => Math.round(n * 100) / 100),
    timeLeft: Math.round(g.timeLeft),
    seeds: g.seeds,
    blooms: g.bloom.count,
    chunks: g.renderer.chunks.size,
    gl: gl.getParameter(gl.VERSION),
    drawCalls: undefined,
  };
})()`);
console.log('game:', JSON.stringify(info));

const glError = await evaluate("window.__sowstone ? window.__sowstone.renderer.gl.getError() : null");
if (glError) problems.push(`WebGL error code ${glError}`);

if (out) {
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 84, captureBeyondViewport: false });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log('wrote', out);
}

if (problems.length) {
  console.log('PROBLEMS:');
  for (const p of problems) console.log(' -', p);
} else {
  console.log('no console errors');
}

ws.close();
chrome.kill();
try { rmSync(profile, { recursive: true, force: true }); } catch { /* windows lock */ }
process.exit(problems.length ? 1 : 0);
