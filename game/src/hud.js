// The island's HUD: a dusk countdown dial, the five blooms and their growth,
// an island minimap, the plant at work, the compass to the nearest sleeping
// shrine, the seed pouch and the hotbar.
import { CARRY, ID, AIR, blockDef } from './blocks.js';
import { tileIcon } from './atlas.js';
import { GOAL_ORDER } from './goals.js';

const $ = (id) => document.getElementById(id);
const DIAL_R = 52;
const DIAL_C = 2 * Math.PI * DIAL_R;

const MAP_COLORS = {
  [ID.GRASS]: '#548b4c',
  [ID.LOAM]: '#6b4a31',
  [ID.STONE]: '#7c7f88',
  [ID.BASALT]: '#4b5060',
  [ID.CINDER]: '#2f3139',
  [ID.GLIMMER]: '#5ed3e2',
  [ID.CRYSTAL]: '#a186ff',
  [ID.PLANK]: '#b07d47',
  [ID.BARK]: '#5d3d25',
  [ID.LANTERN]: '#ffd07a',
  [ID.BLOOM]: '#6fe6cd',
  [ID.PLANTER]: '#8f8f83',
  [ID.SEEDSTONE]: '#e8b94a',
  [ID.ROOF]: '#a85345',
  [ID.BEACON]: '#ffe7a8',
};

export class Hud {
  constructor(world) {
    this.world = world;
    this.el = {
      hud: $('hud'), clock: $('clock'), dialArc: $('dialArc'), goalCount: $('goalCount'),
      goalPips: $('goalPips'), goalList: $('goalList'), seedCount: $('seedCount'),
      seedPanel: $('seedPanel'), seedHint: $('seedHint'), seedLabel: $('seedlabel'),
      hotbar: $('hotbar'), prompt: $('prompt'), compassArrow: $('compassArrow'),
      compassName: $('compassName'), compassDist: $('compassDist'), crosshair: $('crosshair'),
      title: $('title'), end: $('end'), pause: $('pause'), toast: $('toast'),
      minimap: $('minimap'), plantName: $('plantName'), plantState: $('plantState'),
      endTitle: $('endTitle'), endKicker: $('endKicker'), endTime: $('endTime'),
      endSeeds: $('endSeeds'), endMined: $('endMined'), titleSeed: $('titleSeed'),
    };
    this.slots = [];
    this.goalEls = new Map();
    this.lastCounts = '';
    this.lastSelected = -1;
    this.lastSeedShown = -1;
    this.lastPrompt = null;
    this.mapBase = null;
    this.mapTick = 0;
    this.build();
  }

  build() {
    const { hotbar, goalPips, goalList } = this.el;
    hotbar.replaceChildren();
    goalPips.replaceChildren();
    goalList.replaceChildren();
    this.slots.length = 0;
    this.goalEls.clear();

    this.el.seedLabel.textContent = String(this.world.seed % 10000).padStart(4, '0');
    this.el.titleSeed.textContent = String(this.world.seed % 1000000).padStart(6, '0');

    if (this.el.dialArc) {
      this.el.dialArc.style.strokeDasharray = `${DIAL_C} ${DIAL_C}`;
      this.el.dialArc.style.strokeDashoffset = '0';
    }

    for (let i = 0; i < CARRY.length; i++) {
      const id = CARRY[i];
      const def = blockDef(id);
      const slot = document.createElement('div');
      slot.className = 'slot';
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = String(i + 1);
      const canvas = tileIcon(def.tiles[0], 64);
      canvas.title = def.name;
      const cnt = document.createElement('span');
      cnt.className = 'cnt mono';
      cnt.textContent = '0';
      slot.append(num, canvas, cnt);
      hotbar.append(slot);
      this.slots.push({ slot, cnt, id });
    }

    for (let i = 0; i < GOAL_ORDER.length; i++) {
      const pip = document.createElement('div');
      pip.className = 'pip';
      goalPips.append(pip);
    }

    for (const id of GOAL_ORDER) {
      const site = this.world.sites.find((s) => s.id === id);
      if (!site) continue;
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'dot';
      const grow = document.createElement('span');
      grow.className = 'grow';
      const text = document.createElement('span');
      text.className = 'gtext';
      const label = document.createElement('span');
      label.className = 'gname';
      label.textContent = site.name;
      const pct = document.createElement('span');
      pct.className = 'gpct mono';
      pct.textContent = '0%';
      text.append(label, pct);
      const bar = document.createElement('i');
      bar.className = 'gbar';
      const fill = document.createElement('i');
      bar.append(fill);
      grow.append(text, bar);
      li.append(dot, grow);
      goalList.append(li);
      this.goalEls.set(site.id, { li, pct, fill });
    }

    this.mapBase = this.buildMapBase();
    this.mapTick = 0;
    this.lastCounts = '';
    this.lastSelected = -1;
    this.lastSeedShown = -1;
    this.lastPrompt = null;
  }

  setTitleVisible(show) {
    this.el.title.hidden = !show;
  }

  setPlaying(show) {
    this.el.hud.hidden = !show;
    this.el.crosshair.hidden = !show;
    this.el.title.hidden = true;
  }

  setPaused(show) {
    this.el.pause.classList.toggle('show', show);
  }

  updateCounts(counts, selected) {
    const key = CARRY.map((id) => counts[id] || 0).join(',');
    if (key !== this.lastCounts) {
      this.lastCounts = key;
      for (const s of this.slots) {
        const n = counts[s.id] || 0;
        s.cnt.textContent = String(n);
        s.slot.classList.toggle('empty', n === 0);
      }
    }
    if (selected !== this.lastSelected) {
      this.lastSelected = selected;
      for (let i = 0; i < this.slots.length; i++) {
        this.slots[i].slot.classList.toggle('sel', i === selected);
      }
    }
  }

  setSeeds(n) {
    this.el.seedCount.textContent = String(n);
    if (n !== this.lastSeedShown) {
      if (this.lastSeedShown >= 0) {
        this.el.seedPanel.classList.remove('bump');
        void this.el.seedPanel.offsetWidth;
        this.el.seedPanel.classList.add('bump');
        setTimeout(() => this.el.seedPanel.classList.remove('bump'), 400);
      }
      this.lastSeedShown = n;
    }
    this.el.seedHint.textContent = n > 0 ? 'press E at a shrine' : 'mine stone to find them';
  }

  setActivePlant(name, state) {
    if (this.el.plantName.textContent !== name) this.el.plantName.textContent = name;
    if (this.el.plantState.textContent !== state) this.el.plantState.textContent = state;
  }

  update({ timeLeft, totalTime = 15 * 60, done, nearest, bearing, prompt, playerPos, yaw, activePlant }) {
    const t = Math.max(0, Math.ceil(timeLeft));
    const mm = String(Math.floor(t / 60)).padStart(2, '0');
    const ss = String(t % 60).padStart(2, '0');
    this.el.clock.textContent = `${mm}:${ss}`;
    this.el.clock.classList.toggle('hurry', t <= 120);

    if (this.el.dialArc) {
      const frac = Math.max(0, Math.min(1, timeLeft / totalTime));
      this.el.dialArc.style.strokeDashoffset = String(DIAL_C * (1 - frac));
      this.el.dialArc.classList.toggle('hurry', t <= 120);
    }

    this.el.goalCount.textContent = String(done);
    const pips = this.el.goalPips.children;
    for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < done);

    if (nearest) {
      this.el.compassName.textContent = nearest.site.name;
      this.el.compassDist.textContent = `${Math.max(1, Math.round(nearest.dist))} m`;
      this.el.compassArrow.style.transform = `rotate(${bearing}rad)`;
    } else {
      this.el.compassName.textContent = 'all shrines bloom';
      this.el.compassDist.textContent = '';
      this.el.compassArrow.style.transform = 'rotate(0rad)';
    }

    if (activePlant) this.setActivePlant(activePlant.name, activePlant.state);
    if (yaw !== undefined) this.lastYaw = yaw;

    if (prompt !== this.lastPrompt) {
      this.lastPrompt = prompt;
      if (prompt) {
        this.el.prompt.hidden = false;
        this.el.prompt.innerHTML = prompt;
      } else {
        this.el.prompt.hidden = true;
      }
    }

    this.drawMinimap(playerPos, nearest);
  }

  setGoalStates(nearestId, playerPos) {
    for (const [id, refs] of this.goalEls) {
      const site = this.world.sites.find((s) => s.id === id);
      const done = !!(site && site.done);
      let progress = done ? 1 : 0;
      if (!done && site && playerPos) {
        const d = Math.hypot(site.pos[0] - playerPos[0], site.pos[2] - playerPos[2]);
        progress = Math.max(0.02, Math.min(0.94, 1 - d / 46));
      }
      refs.li.classList.toggle('done', done);
      refs.li.classList.toggle('near', id === nearestId && !done);
      refs.pct.textContent = `${Math.round(progress * 100)}%`;
      refs.fill.style.width = `${Math.round(progress * 100)}%`;
    }
  }

  buildMapBase() {
    const world = this.world;
    const canvas = document.createElement('canvas');
    canvas.width = world.w;
    canvas.height = world.d;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(world.w, world.d);
    for (let x = 0; x < world.w; x++) {
      for (let z = 0; z < world.d; z++) {
        const top = world.topAt(x, z);
        if (top < 0) continue;
        let id = world.get(x, top, z);
        if (id === AIR) id = world.get(x, top - 1, z);
        if (id === AIR) continue;
        const hex = MAP_COLORS[id] || '#6f7580';
        const i = (z * world.w + x) * 4;
        img.data[i] = parseInt(hex.slice(1, 3), 16);
        img.data[i + 1] = parseInt(hex.slice(3, 5), 16);
        img.data[i + 2] = parseInt(hex.slice(5, 7), 16);
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  drawMinimap(playerPos, nearest) {
    const canvas = this.el.minimap;
    if (!canvas || !playerPos) return;
    const world = this.world;
    // Refresh the baked terrain every so often so blooms and mining show up.
    if (++this.mapTick % 45 === 0) this.mapBase = this.buildMapBase();
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const s = size / world.w;
    const half = size / 2;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(8, 11, 22, 0.85)';
    ctx.fillRect(0, 0, size, size);
    if (this.mapBase) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.mapBase, 0, 0, size, size);
    }

    // the geode under the island
    const cave = world.cave;
    if (cave) {
      ctx.strokeStyle = 'rgba(161, 134, 255, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc((cave.x + 0.5) * s, (cave.z + 0.5) * s, Math.max(3, cave.radius * s * 0.55), 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const site of world.sites) {
      const px = (site.pos[0] + 0.5) * s;
      const pz = (site.pos[2] + 0.5) * s;
      const done = !!site.done;
      const near = nearest && nearest.site.id === site.id;
      ctx.beginPath();
      ctx.arc(px, pz, near ? 4 : 3, 0, Math.PI * 2);
      ctx.fillStyle = done ? '#6fe6cd' : near ? '#ffca72' : 'rgba(255, 236, 202, 0.75)';
      ctx.fill();
      if (near && !done) {
        ctx.strokeStyle = 'rgba(255, 202, 114, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, pz, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // the player, a little arrow pointing where the island is faced
    const px = (playerPos[0] + 0.5) * s;
    const pz = (playerPos[2] + 0.5) * s;
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(this.lastYaw ?? 0);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.4, 5);
    ctx.lineTo(0, 2.4);
    ctx.lineTo(-4.4, 5);
    ctx.closePath();
    ctx.fillStyle = '#fff4df';
    ctx.strokeStyle = 'rgba(10, 14, 26, 0.9)';
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 236, 202, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  toast(text, big = false) {
    const div = document.createElement('div');
    div.className = 'toastline' + (big ? ' big' : '');
    div.textContent = text;
    this.el.toast.append(div);
    setTimeout(() => {
      div.classList.add('out');
      setTimeout(() => div.remove(), 520);
    }, 1900);
    // Never let the feed stack three deep: keep the newest two.
    while (this.el.toast.children.length > 2) this.el.toast.firstChild.remove();
  }

  showEnd(win, stats) {
    this.el.end.classList.add('show');
    this.el.end.classList.toggle('lose', !win);
    this.el.endKicker.textContent = win ? 'the island is awake' : 'the island falls asleep';
    this.el.endTitle.innerHTML = win ? 'SOWSTONE<br>BLOOMS' : 'THE ISLAND<br>SLEEPS';
    const left = Math.max(0, stats.timeLeft);
    this.el.endTime.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    this.el.endSeeds.textContent = String(stats.planted);
    this.el.endMined.textContent = String(stats.mined);
    this.el.crosshair.hidden = true;
    this.el.hud.hidden = true;
    this.el.prompt.hidden = true;
    this.el.pause.classList.remove('show');
  }

  hideEnd() {
    this.el.end.classList.remove('show');
  }
}
