// The island's HUD: the clock until it sleeps, the five blooms and their pips,
// the compass to the nearest sleeping shrine, the seed pouch and the hotbar.
import { CARRY, blockDef } from './blocks.js';
import { tileIcon } from './atlas.js';
import { GOAL_ORDER } from './goals.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(world) {
    this.world = world;
    this.el = {
      hud: $('hud'), clock: $('clock'), goalCount: $('goalCount'), goalPips: $('goalPips'),
      goalList: $('goalList'), seedCount: $('seedCount'), seedPanel: $('seedPanel'),
      seedHint: $('seedHint'), seedLabel: $('seedlabel'), hotbar: $('hotbar'),
      prompt: $('prompt'), compassArrow: $('compassArrow'), compassName: $('compassName'),
      compassDist: $('compassDist'), crosshair: $('crosshair'), title: $('title'),
      end: $('end'), pause: $('pause'), toast: $('toast'),
      endTitle: $('endTitle'), endKicker: $('endKicker'), endTime: $('endTime'),
      endSeeds: $('endSeeds'), endMined: $('endMined'), titleSeed: $('titleSeed'),
    };
    this.slots = [];
    this.goalEls = new Map();
    this.lastCounts = '';
    this.lastSelected = -1;
    this.lastSeedShown = -1;
    this.lastPrompt = null;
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
      const label = document.createElement('span');
      label.textContent = site.name;
      li.append(dot, label);
      goalList.append(li);
      this.goalEls.set(site.id, li);
    }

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

  update({ timeLeft, done, nearest, bearing, prompt }) {
    const t = Math.max(0, Math.ceil(timeLeft));
    const mm = String(Math.floor(t / 60)).padStart(2, '0');
    const ss = String(t % 60).padStart(2, '0');
    this.el.clock.textContent = `${mm}:${ss}`;
    this.el.clock.classList.toggle('hurry', t <= 120);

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

    if (prompt !== this.lastPrompt) {
      this.lastPrompt = prompt;
      if (prompt) {
        this.el.prompt.hidden = false;
        this.el.prompt.innerHTML = prompt;
      } else {
        this.el.prompt.hidden = true;
      }
    }
  }

  setGoalStates(nearestId) {
    for (const [id, el] of this.goalEls) {
      const site = this.world.sites.find((s) => s.id === id);
      const done = !!(site && site.done);
      el.classList.toggle('done', done);
      el.classList.toggle('near', id === nearestId && !done);
    }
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
    while (this.el.toast.children.length > 3) this.el.toast.firstChild.remove();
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
