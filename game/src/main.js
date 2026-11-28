// SOWSTONE's play loop: boot the island, run the clock, mine and place blocks,
// plant seeds at the shrines, and end the round in bloom or in sleep.
import { Renderer } from './renderer.js';
import { World, makeFloater } from './world.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Bloom } from './goals.js';
import { Particles } from './particles.js';
import { Sfx } from './audio.js';
import { raycast } from './raycast.js';
import { AIR, ID, CARRY, START_STACK, blockDef } from './blocks.js';
import { readShot, stageShot } from './shots.js';

const CLOCK = 15 * 60;        // fifteen minutes until the island sleeps
const REACH = 6;              // how far the crosshair can touch a block
const MINE_RATE = 0.24;       // seconds between blocks while the button is held
const PLACE_RATE = 0.18;

const GOLD = [1.0, 0.82, 0.35];
const TEAL = [0.55, 0.98, 0.86];

const DUST = new Map([
  [ID.GRASS, [0.35, 0.62, 0.32]],
  [ID.LOAM, [0.45, 0.31, 0.21]],
  [ID.STONE, [0.56, 0.57, 0.61]],
  [ID.BASALT, [0.28, 0.30, 0.36]],
  [ID.CINDER, [0.20, 0.20, 0.23]],
  [ID.GLIMMER, [0.35, 0.85, 0.95]],
  [ID.CRYSTAL, [0.66, 0.52, 0.98]],
  [ID.PLANK, [0.66, 0.45, 0.26]],
  [ID.BARK, [0.36, 0.24, 0.15]],
  [ID.LANTERN, [1.0, 0.79, 0.42]],
  [ID.BLOOM, [0.45, 0.95, 0.82]],
  [ID.PLANTER, [0.62, 0.62, 0.58]],
  [ID.SEEDSTONE, [0.95, 0.77, 0.35]],
  [ID.ROOF, [0.66, 0.33, 0.27]],
  [ID.BEACON, [1.0, 0.90, 0.65]],
]);

// Small islands drifting in the same sky, so the horizon has company.
const FLOATERS = [
  { seed: 21, radius: 12, height: 26, at: [-46, 24, -58] },
  { seed: 74, radius: 9, height: 22, at: [126, 36, 42] },
  { seed: 138, radius: 7, height: 18, at: [30, 44, 136] },
  { seed: 205, radius: 15, height: 28, at: [-124, 10, 70] },
];

function initialSeed() {
  const asked = Number(new URLSearchParams(location.search).get('seed'));
  if (Number.isFinite(asked) && asked > 0) return asked >>> 0;
  return ((Math.random() * 1e9) >>> 0) || 1;
}

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.sfx = new Sfx();
    this.time = 0;
    this.shot = readShot();
    this.shotReady = false;
    this.lastFrame = performance.now();

    this.input = new Input(canvas, {
      sensitivity: 0.0022,
      onKey: (code) => this.onKey(code),
      onLook: (dx, dy) => this.onLook(dx, dy),
      onMinePress: () => this.onMinePress(),
      onPlacePress: () => this.onPlacePress(),
      onWheel: (step) => this.onWheel(step),
      onLockChange: (locked) => this.onLockChange(locked),
    });

    this.wireClicks();
    this.newIsland(initialSeed());
    if (this.shot) stageShot(this, this.shot);

    requestAnimationFrame((now) => this.frame(now));
  }

  wireClicks() {
    document.getElementById('title').addEventListener('click', () => {
      if (this.state === 'title') this.start();
    });
    document.getElementById('pause').addEventListener('click', () => {
      if (this.state === 'paused') this.input.requestLock();
    });
    document.getElementById('end').addEventListener('click', () => {
      if (this.state === 'over') this.restart();
    });
    this.canvas.addEventListener('mousedown', () => {
      if (this.state === 'playing' && !this.input.locked && !this.shot) this.input.requestLock();
    });
  }

  /* ------------------------------ islands ---------------------------- */

  newIsland(seed) {
    this.seed = seed >>> 0 || 1;
    this.world = new World(this.seed);
    this.player = new Player(this.world);
    this.bloom = new Bloom(this.world);
    this.particles = new Particles();
    this.carried = { ...START_STACK };
    this.seeds = 0;
    this.mined = 0;
    this.selected = 0;
    this.timeLeft = CLOCK;
    this.finishAt = null;
    this.highlight = null;
    this.pinnedHighlight = null;
    this.activePlant = { name: '—', state: 'mine stone for seeds' };
    this.shotEmit = 0;
    this.mineCooldown = 0;
    this.placeCooldown = 0;
    this.state = 'title';
    this.player.yaw = 0.55;
    this.player.pitch = -0.04;

    this.renderer.setWorld(this.world);
    for (const f of FLOATERS) {
      this.renderer.addFloater(makeFloater(f.seed, f.radius, f.height), f.at);
    }

    this.hud = new Hud(this.world);
    this.hud.setPaused(false);
    this.hud.hideEnd();
    this.hud.setTitleVisible(true);
    this.el = this.hud.el;
    this.el.hud.hidden = true;
    this.el.crosshair.hidden = true;
    this.input.enabled = false;
    this.hud.updateCounts(this.carried, this.selected);
    this.hud.setSeeds(0);
  }

  start({ lock = true } = {}) {
    if (this.state === 'playing') return;
    if (this.state === 'title') {
      this.player.respawn();
      this.player.yaw = 0.62;
      this.player.pitch = -0.02;
    }
    this.state = 'playing';
    this.sfx.wake();
    this.input.enabled = true;
    this.hud.hideEnd();
    this.hud.setPaused(false);
    this.hud.setPlaying(true);
    this.refreshHud();
    if (lock && !this.shot) this.input.requestLock();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.enabled = false;
    this.hud.setPaused(true);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.input.enabled = true;
    this.hud.setPaused(false);
  }

  restart() {
    this.newIsland(((Math.random() * 1e9) >>> 0) || 1);
    this.start();
  }

  finish(win) {
    if (this.state === 'over') return;
    this.state = 'over';
    this.highlight = null;
    this.input.enabled = false;
    this.input.mouse.left = false;
    this.input.mouse.right = false;
    this.input.releaseLock();
    this.hud.showEnd(win, {
      timeLeft: this.timeLeft,
      planted: this.bloom.planted,
      mined: this.mined,
    });
    if (win) this.sfx.win(); else this.sfx.lose();
  }

  /* ------------------------------- input ----------------------------- */

  onKey(code) {
    if (this.state === 'title') {
      if (code === 'Enter' || code === 'Space') this.start();
      else if (code === 'KeyR') this.newIsland(((Math.random() * 1e9) >>> 0) || 1);
      return;
    }
    if (this.state === 'over') {
      if (code === 'KeyR' || code === 'Enter') this.restart();
      return;
    }
    if (this.state === 'paused') return;
    if (code === 'KeyR') {
      this.restart();
      return;
    }
    if (code === 'Escape') {
      this.pause();
      this.input.releaseLock();
      return;
    }
    if (code === 'KeyE') {
      this.plantSeed();
      return;
    }
    if (/^Digit[1-6]$/.test(code)) this.selected = Number(code.slice(5)) - 1;
  }

  onLook(dx, dy) {
    if (this.state !== 'playing') return;
    this.player.yaw += dx;
    const pitch = this.player.pitch - dy;
    this.player.pitch = Math.max(-1.52, Math.min(1.52, pitch));
  }

  onWheel(step) {
    const n = CARRY.length;
    this.selected = (this.selected + (step >= 0 ? 1 : -1) + n) % n;
  }

  onMinePress() {
    if (this.state !== 'playing') return;
    this.mineOnce();
    this.mineCooldown = MINE_RATE;
  }

  onPlacePress() {
    if (this.state !== 'playing') return;
    this.placeOnce();
    this.placeCooldown = PLACE_RATE;
  }

  onLockChange(locked) {
    if (this.shot) return;
    if (!locked && this.state === 'playing') this.pause();
    else if (locked && this.state === 'paused') this.resume();
  }

  /* ------------------------------ actions ---------------------------- */

  breakBlockAt(x, y, z) {
    const id = this.world.get(x, y, z);
    if (id === AIR) return;
    if (this.world.protected.has(`${x},${y},${z}`)) {
      this.hud.toast('the shrine holds its stone');
      return;
    }
    const def = blockDef(id);
    this.world.set(x, y, z, AIR);
    this.carried[def.drops] = (this.carried[def.drops] || 0) + 1;
    this.mined++;
    const dust = DUST.get(id) || DUST.get(ID.STONE);
    this.particles.burst(x + 0.5, y + 0.5, z + 0.5, dust, 16, 3.4, 0.55, 1.0, 14);
    if (def.seed > 0 && Math.random() < def.seed) {
      this.seeds++;
      this.activePlant = { name: 'Sown Seed', state: 'carry it to a shrine' };
      this.sfx.seed();
      this.particles.sparkle(x + 0.5, y + 0.9, z + 0.5, GOLD, 10);
      this.hud.toast('a sown seed', true);
    } else {
      this.sfx.mine();
    }
  }

  mineOnce() {
    const hit = this.highlight;
    if (!hit) return;
    this.breakBlockAt(hit.x, hit.y, hit.z);
  }

  placeOnce() {
    const hit = this.highlight;
    if (!hit) return;
    const id = CARRY[this.selected];
    if (!this.carried[id]) {
      this.hud.toast(`no ${blockDef(id).name.toLowerCase()} left`);
      return;
    }
    const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    if (x < 0 || y < 0 || z < 0 || x >= this.world.w || y >= this.world.h || z >= this.world.d) return;
    if (this.world.get(x, y, z) !== AIR) return;
    if (this.blocksPlayer(x, y, z)) return;
    this.world.set(x, y, z, id);
    this.carried[id]--;
    this.sfx.place();
    this.particles.burst(x + 0.5, y + 0.5, z + 0.5, DUST.get(id) || GOLD, 6, 1.3, 0.3, 0.5, 9);
  }

  blocksPlayer(x, y, z) {
    const p = this.player.pos;
    const half = 0.32;
    return p[0] + half > x && p[0] - half < x + 1 &&
      p[2] + half > z && p[2] - half < z + 1 &&
      p[1] + 1.8 > y && p[1] < y + 1;
  }

  plantSeed() {
    const site = this.bloom.inRange(this.player.pos);
    if (!site) return;
    if (this.seeds <= 0) {
      this.hud.toast('no seed to plant');
      return;
    }
    const points = this.bloom.plant(site);
    this.seeds--;
    this.sfx.plant();
    for (const p of points) this.particles.sparkle(p[0], p[1], p[2], TEAL, 12);
    this.particles.burst(site.pos[0], site.pos[1] + 1, site.pos[2], TEAL, 42, 4.6, 0.6, 1.8, 3);
    this.activePlant = { name: site.name, state: 'blooming · keep it growing' };
    this.hud.toast(`${site.name} blooms`, true);
    this.refreshHud();
    if (this.bloom.complete) this.finishAt = this.time + 1.7;
  }

  /* -------------------------------- loop ----------------------------- */

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.time += dt;
    this.update(dt);
    this.render();
    requestAnimationFrame((t) => this.frame(t));
  }

  update(dt) {
    if (this.state === 'title') this.titleCamera();

    if (this.state === 'playing') {
      // A staged screenshot scene holds still; the game itself never does.
      if (!this.shot) {
        this.player.update(dt, this.input.moveVector());
        this.timeLeft = Math.max(0, this.timeLeft - dt);

        if (this.player.pos[1] < -4.5) {
          this.sfx.fall();
          this.hud.toast('the wind carries you back');
        }

        this.mineCooldown = Math.max(0, this.mineCooldown - dt);
        this.placeCooldown = Math.max(0, this.placeCooldown - dt);
        if (this.input.mouse.left && this.mineCooldown === 0) {
          this.mineOnce();
          this.mineCooldown = MINE_RATE;
        }
        if (this.input.mouse.right && this.placeCooldown === 0) {
          this.placeOnce();
          this.placeCooldown = PLACE_RATE;
        }

        if (this.finishAt !== null && this.time >= this.finishAt) {
          this.finishAt = null;
          this.finish(true);
        } else if (this.timeLeft <= 0) {
          this.finish(false);
        }
      }

      this.highlight = this.pinnedHighlight ?? raycast(this.world, this.player.eye(), this.player.lookDir(), REACH);
      if (this.shot) this.emitShotSparks(dt);
      this.refreshHud();
    } else if (this.state === 'paused') {
      this.highlight = null;
    }

    this.particles.update(dt);
  }

  /** Keep staged scenes alive: a pick striking crystal, or a drifting geode. */
  emitShotSparks(dt) {
    this.shotEmit += dt;
    if (this.shotEmit < 0.09) return;
    this.shotEmit = 0;
    if (this.shot === 'cover' && this.pinnedHighlight) {
      const h = this.pinnedHighlight;
      this.particles.burst(h.x + 0.5, h.y + 0.5, h.z + 0.5, [0.66, 0.52, 0.98], 5, 1.9, 0.3, 0.8, 2);
      this.particles.sparkle(h.x + 0.5, h.y + 0.8, h.z + 0.5, [1.0, 0.82, 0.35], 2);
    } else if (this.shot === 'cave' && this.world.cave) {
      const c = this.world.cave;
      const a = this.time * 1.7;
      const x = c.x + Math.cos(a * 3.1) * 4.4;
      const y = c.y + Math.sin(a * 2.3) * 2.6;
      const z = c.z + Math.sin(a * 3.7) * 4.4;
      this.particles.sparkle(x + 0.5, y, z + 0.5, [0.66, 0.52, 0.98], 2);
    }
  }

  /** A slow orbit above the rim while the title screen is up. */
  titleCamera() {
    const [cx, cz] = this.world.center;
    const angle = 0.62 + this.time * 0.05;
    const radius = 62;
    const eye = [cx + Math.sin(angle) * radius, 52, cz + Math.cos(angle) * radius];
    this.player.pos = eye;
    this.player.bob = 0;
    const target = [cx, 26, cz];
    const dx = target[0] - eye[0];
    const dy = target[1] - (eye[1] + 1.62);
    const dz = target[2] - eye[2];
    this.player.yaw = Math.atan2(dx, -dz);
    this.player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  bearingTo(near) {
    if (!near) return 0;
    const dx = near.site.pos[0] - this.player.pos[0];
    const dz = near.site.pos[2] - this.player.pos[2];
    let rel = Math.atan2(dx, -dz) - this.player.yaw;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    return rel;
  }

  refreshHud() {
    const near = this.bloom.nearest(this.player.pos);
    const site = this.bloom.inRange(this.player.pos);
    let prompt = null;
    if (this.state === 'playing') {
      if (site) prompt = this.seeds > 0 ? '<b>E</b> plant a sown seed' : '<b>mine stone</b> to find a seed';
      else if (this.seeds > 0 && near) prompt = `<b>carry the seed</b> to ${near.site.name.toLowerCase()}`;
    }
    this.hud.update({
      timeLeft: this.timeLeft,
      totalTime: CLOCK,
      done: this.bloom.count,
      nearest: near,
      bearing: this.bearingTo(near),
      prompt,
      playerPos: this.player.pos,
      yaw: this.player.yaw,
      activePlant: this.activePlant,
    });
    this.hud.setGoalStates(near ? near.site.id : null, this.player.pos);
    this.hud.updateCounts(this.carried, this.selected);
    this.hud.setSeeds(this.seeds);
  }

  beams() {
    const out = [];
    const pulse = 0.52 + Math.sin(this.time * 2.1) * 0.16;
    for (const site of this.bloom.ordered()) {
      if (!this.bloom.done.has(site.id)) continue;
      out.push({
        x: site.pos[0], y: site.pos[1] + 1, z: site.pos[2],
        width: 1.7, height: 24, color: TEAL, alpha: pulse,
      });
    }
    return out;
  }

  render() {
    const camera = {
      pos: this.player.eye(),
      yaw: this.player.yaw,
      pitch: this.player.pitch,
      fov: 72,
    };
    // golden hour: the sun sits low and warm over the island
    const golden = this.shot === 'cover';
    this.renderer.render({
      camera,
      time: this.time,
      particles: this.particles.renderList(),
      highlight: this.state === 'playing' ? this.highlight : null,
      beams: this.beams(),
      sun: golden ? [0.88, 0.12, -0.46] : undefined,
      fogColor: golden ? [0.97, 0.74, 0.53] : undefined,
    });
    if (this.shot && !this.shotReady) {
      this.shotReady = true;
      requestAnimationFrame(() => requestAnimationFrame(() => { window.__shotReady = true; }));
    }
  }
}

/* --------------------------------- boot -------------------------------- */

const canvas = document.getElementById('view');
try {
  window.__sowstone = new Game(canvas);
} catch (err) {
  const message = document.createElement('div');
  message.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;padding:8vw;text-align:center;font:15px/1.7 Georgia,serif;color:#f7ecda;background:#0b0f1d;z-index:99';
  message.innerHTML = `<div><b style="font-size:22px;letter-spacing:.3em">SOWSTONE</b><br><br>${
    String(err && err.message ? err.message : err)
  }<br><br><span style="opacity:.6;font-size:12px;letter-spacing:.2em">OPEN IN A DESKTOP CHROME WITH WEBGL2</span></div>`;
  document.body.append(message);
  throw err;
}
