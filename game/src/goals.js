// Planting a Sown Seed at a shrine makes the old place grow again. Each shrine
// has its own structure, and all five blooming by 15:00 wins the island.
import { ID, AIR } from './blocks.js';

export const GOAL_ORDER = ['hearth', 'lanterns', 'crystal', 'span', 'cairn'];

function inward(mx, mz) {
  const dx = 40 - mx, dz = 40 - mz;
  const l = Math.hypot(dx, dz) || 1;
  return [dx / l, dz / l];
}

function growHearth(world, site) {
  const [mx, my, mz] = site.marker;
  const y = my + 1;
  for (let dx = -4; dx <= 4; dx++) {
    for (let dz = -4; dz <= 4; dz++) {
      const edge = Math.abs(dx) === 4 || Math.abs(dz) === 4;
      for (let h = 0; h < 5; h++) world.set(mx + dx, y + h, mz + dz, AIR);
      if (edge) {
        const h = Math.abs(dx) === 4 && Math.abs(dz) === 4 ? 4 : 3;
        for (let k = 0; k < h; k++) world.set(mx + dx, y + k, mz + dz, k === h - 1 && h === 3 ? ID.BARK : ID.PLANK);
      }
      world.set(mx + dx, y + 4, mz + dz, ID.ROOF);
      if ((Math.abs(dx) + Math.abs(dz)) % 3 === 0) world.set(mx + dx, y - 1, mz + dz, ID.PLANK);
    }
  }
  // doorway facing the middle of the island
  const [inX, inZ] = inward(mx, mz);
  for (let dx = -4; dx <= 4; dx++) {
    for (let dz = -4; dz <= 4; dz++) {
      if (Math.abs(dx) !== 4 && Math.abs(dz) !== 4) continue;
      const dot = (dx / 4) * inX + (dz / 4) * inZ;
      if (dot > 0.72) {
        for (let h = 0; h < 3; h++) world.set(mx + dx, y + h, mz + dz, AIR);
      }
    }
  }
  world.set(mx - 3, y + 1, mz - 3, ID.LANTERN);
  world.set(mx + 3, y + 1, mz + 3, ID.LANTERN);
  world.set(mx - 3, y + 1, mz + 3, ID.BLOOM);
  world.set(mx + 3, y + 1, mz - 3, ID.BLOOM);
  world.set(mx, y + 5, mz, ID.BEACON);
  // a little garden ring
  for (let a = 0; a < 8; a++) {
    const ax = Math.round(mx + Math.cos(a * 0.78) * 5.6);
    const az = Math.round(mz + Math.sin(a * 0.78) * 5.6);
    const gy = world.surface(ax, az);
    if (gy > 0 && world.get(ax, gy + 1, az) === AIR && a % 2 === 0) world.set(ax, gy + 1, az, ID.BLOOM);
  }
  return [[mx + 0.5, y + 2, mz + 0.5]];
}

function growLanterns(world, site) {
  const [mx, my, mz] = site.marker;
  const y = my + 1;
  const beams = [];
  for (let dx = -9; dx <= 9; dx++) {
    for (let dz = -9; dz <= 9; dz++) {
      const x = mx + dx, z = mz + dz;
      const b = world.get(x, y - 1, z);
      if (b === ID.PLANTER && (dx + dz) % 2 === 0) world.set(x, y - 1, z, ID.BLOOM);
      if (b === ID.PLANTER) beams.push([x + 0.5, y, z + 0.5]);
      if (b === ID.BARK) {
        let top = y;
        while (top < y + 5 && world.get(x, top, z) === ID.BARK) top++;
        world.set(x, top, z, ID.LANTERN);
      }
    }
  }
  // flowers beside the walk
  for (let i = -7; i <= 7; i += 3) {
    const gx = mx + i, gz = mz + (i % 2 ? 2 : -2);
    const gy = world.surface(gx, gz);
    if (gy > 0 && world.get(gx, gy + 1, gz) === AIR) world.set(gx, gy + 1, gz, ID.BLOOM);
  }
  return beams;
}

function growCrystal(world, site) {
  const [x, y, z] = site.marker;
  const base = y + 1;
  for (let h = 2; h < 18; h += 2) {
    const t = h / 18;
    const r = 3.9 * Math.pow(1 - t, 0.82) + 0.7;
    const a = h * 1.7;
    const px = Math.round(x + Math.cos(a) * r);
    const pz = Math.round(z + Math.sin(a) * r);
    world.set(px, base + h, pz, ID.BLOOM);
    const px2 = Math.round(x + Math.cos(a + 2.4) * r);
    const pz2 = Math.round(z + Math.sin(a + 2.4) * r);
    world.set(px2, base + h, pz2, ID.CRYSTAL);
  }
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (Math.hypot(dx, dz) <= 2.1) world.set(x + dx, base + 18, z + dz, ID.BLOOM);
    }
  }
  world.set(x, base + 19, z, ID.BEACON);
  // bloom vents around the mound
  for (let a = 0; a < 10; a++) {
    const px = Math.round(x + Math.cos(a * 0.63) * 5.2);
    const pz = Math.round(z + Math.sin(a * 0.63) * 5.2);
    const gy = world.surface(px, pz);
    if (gy > 0 && world.get(px, gy + 1, pz) === AIR) world.set(px, gy + 1, pz, ID.BLOOM);
  }
  return [[x, base + 9, z], [x, base + 18, z]];
}

function growSpan(world, site) {
  const [sx, sy, sz] = site.pos;
  const [dx, dz] = inward(sx, sz);
  let ex = sx, ez = sz;
  for (let i = 1; i <= 14; i++) {
    const cx = Math.round(sx + dx * -i * 1.0);
    const cz = Math.round(sz + dz * -i * 1.0);
    const px = Math.round(-dz), pz = Math.round(dx);
    for (let w = -1; w <= 1; w++) {
      const bx = cx + px * w, bz = cz + pz * w;
      world.set(bx, Math.round(sy) - 1, bz, ID.PLANK);
      world.set(bx, Math.round(sy), bz, AIR);
      world.set(bx, Math.round(sy) + 1, bz, AIR);
      world.set(bx, Math.round(sy) + 2, bz, AIR);
    }
    if (i % 4 === 0) {
      world.set(cx + px * 2, Math.round(sy) - 1, cz + pz * 2, ID.BARK);
      world.set(cx + px * 2, Math.round(sy), cz + pz * 2, ID.LANTERN);
    }
    ex = cx; ez = cz;
  }
  // a small floating garden at the far end
  const gy = Math.round(sy);
  for (let ox = -4; ox <= 4; ox++) {
    for (let oz = -4; oz <= 4; oz++) {
      const d = Math.hypot(ox, oz);
      if (d > 4.2) continue;
      for (let h = 1; h <= 5; h++) world.set(ex + ox, gy - 1 - h, ez + oz, h === 5 ? ID.BASALT : ID.STONE);
      world.set(ex + ox, gy - 1, ez + oz, d < 2.4 ? ID.PLANK : ID.GRASS);
    }
  }
  for (let h = 0; h < 4; h++) world.set(ex, gy + h, ez, ID.CRYSTAL);
  world.set(ex + 1, gy + 1, ez, ID.BLOOM);
  world.set(ex - 2, gy, ez + 1, ID.LANTERN);
  return [[ex + 0.5, gy + 1, ez + 0.5], [ex + 0.5, gy + 4, ez + 0.5]];
}

function growCairn(world, site) {
  const [mx, my, mz] = site.marker;
  const y = my + 1;
  for (let h = 2; h < 8; h++) {
    world.set(mx + 2, y + h, mz, h % 3 === 0 ? ID.LANTERN : ID.BASALT);
    world.set(mx + 2, y + h, mz + 1, ID.BASALT);
  }
  world.set(mx + 2, y + 8, mz, ID.BEACON);
  for (let a = 0; a < 12; a++) {
    const px = Math.round(mx + Math.cos(a * 0.53) * (3 + (a % 3)));
    const pz = Math.round(mz + Math.sin(a * 0.53) * (3 + (a % 3)));
    const gy = world.surface(px, pz);
    if (gy > 0 && world.get(px, gy + 1, pz) === AIR) world.set(px, gy + 1, pz, ID.BLOOM);
  }
  world.set(mx - 3, y, mz, ID.LANTERN);
  world.set(mx + 1, y, mz - 3, ID.LANTERN);
  return [[mx + 2.5, y + 5, mz + 0.5], [mx + 0.5, y, mz + 0.5]];
}

const GROW = {
  hearth: growHearth,
  lanterns: growLanterns,
  crystal: growCrystal,
  span: growSpan,
  cairn: growCairn,
};

export class Bloom {
  constructor(world) {
    this.world = world;
    this.sites = world.sites;
    this.done = new Set();
    this.planted = 0;
  }

  get total() { return GOAL_ORDER.length; }
  get count() { return this.done.size; }
  get complete() { return this.done.size >= GOAL_ORDER.length; }

  ordered() {
    return GOAL_ORDER.map((id) => this.sites.find((s) => s.id === id)).filter(Boolean);
  }

  nearest(pos) {
    let best = null, bd = Infinity;
    for (const s of this.sites) {
      if (this.done.has(s.id)) continue;
      const d = Math.hypot(s.pos[0] - pos[0], s.pos[2] - pos[2], (s.pos[1] - pos[1]) * 0.6);
      if (d < bd) { bd = d; best = s; }
    }
    return best ? { site: best, dist: bd } : null;
  }

  inRange(pos) {
    for (const s of this.sites) {
      if (this.done.has(s.id)) continue;
      const d = Math.hypot(s.pos[0] - pos[0], (s.pos[1] - pos[1]) * 0.7, s.pos[2] - pos[2]);
      if (d <= s.radius) return s;
    }
    return null;
  }

  plant(site) {
    if (!site || this.done.has(site.id)) return null;
    this.done.add(site.id);
    site.done = true;
    this.planted++;
    const points = GROW[site.id] ? GROW[site.id](this.world, site) : [];
    return points;
  }
}
