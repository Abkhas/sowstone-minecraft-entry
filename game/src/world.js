// SOWSTONE's world: one seeded flying island, a cinder hill black with coal,
// a hollow geode full of crystal, five old shrines and the seeds buried between them.
import { AIR, ID } from './blocks.js';

export const CHUNK = 16;
export const W = 80;
export const H = 64;
export const D = 80;

const CX = W / 2;
const CZ = D / 2;
const RIM = 27;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x, z, seed) {
  return vnoise(x * 0.09, z * 0.09, seed) * 0.58 +
    vnoise(x * 0.22, z * 0.22, seed + 17) * 0.29 +
    vnoise(x * 0.51, z * 0.51, seed + 41) * 0.13;
}

export class World {
  constructor(seed) {
    this.seed = (seed >>> 0) || 1;
    this.w = W; this.h = H; this.d = D;
    this.blocks = new Uint8Array(W * H * D);
    this.top = new Int16Array(W * D).fill(-1);
    this.dirty = new Set();
    this.sites = [];
    this.protected = new Set();
    this.center = [CX, CZ];
    this.spawn = [CX + 0.5, 38, CZ + 0.5];
    this.cave = null;
    this.rim = RIM;
    this.generate();
    this.dirty.clear();
  }

  idx(x, y, z) { return (x * H + y) * D + z; }

  get(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D) return AIR;
    return this.blocks[(x * H + y) * D + z];
  }

  set(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D) return;
    const i = (x * H + y) * D + z;
    if (this.blocks[i] === id) return;
    this.blocks[i] = id;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          this.dirty.add(`${(x + dx) >> 4},${(y + dy) >> 4},${(z + dz) >> 4}`);
        }
      }
    }
  }

  topAt(x, z) {
    if (x < 0 || z < 0 || x >= W || z >= D) return -1;
    return this.top[x * D + z];
  }

  surface(x, z) {
    for (let y = H - 1; y >= 0; y--) if (this.get(x, y, z) !== AIR) return y;
    return -1;
  }

  takeDirty() {
    const d = this.dirty;
    this.dirty = new Set();
    return d;
  }

  /* ------------------------------------------------------------------ */

  generate() {
    const seed = this.seed;
    const rand = mulberry32(seed);
    const baseAngle = rand() * Math.PI * 2;
    const angles = [];
    for (let i = 0; i < 5; i++) angles.push(baseAngle + (i / 5) * Math.PI * 2 + (rand() - 0.5) * 0.34);

    const hillAngle = angles[4];
    const hillX = Math.round(CX + Math.cos(hillAngle) * RIM * 0.52);
    const hillZ = Math.round(CZ + Math.sin(hillAngle) * RIM * 0.52);

    // --- height field -------------------------------------------------
    for (let x = 0; x < W; x++) {
      for (let z = 0; z < D; z++) {
        const dx = x - CX, dz = z - CZ;
        const dist = Math.hypot(dx, dz);
        const ang = Math.atan2(dz, dx);
        const rim = RIM * (0.85 + 0.19 * vnoise(Math.cos(ang) * 2.6 + 3, Math.sin(ang) * 2.6 + 3, seed));
        if (dist > rim) continue;
        const d = dist / rim;
        let h = 33 - 11 * Math.pow(d, 2.3) + (fbm(x * 1.35, z * 1.35, seed) - 0.5) * 4.6;
        h += 8.6 * Math.exp(-(((x - hillX) ** 2 + (z - hillZ) ** 2) / (2 * 6.4 * 6.4)));
        this.top[x * D + z] = Math.round(h);
      }
    }

    // --- rock body ----------------------------------------------------
    for (let x = 0; x < W; x++) {
      for (let z = 0; z < D; z++) {
        const top = this.top[x * D + z];
        if (top < 0) continue;
        const dx = x - CX, dz = z - CZ;
        const dist = Math.hypot(dx, dz);
        const d = Math.min(1, dist / RIM);
        const depth = 7 + 27 * Math.pow(1 - d, 1.05) + (fbm(x * 2.1, z * 2.1, seed + 7) - 0.5) * 5;
        const bottom = Math.max(3, Math.round(top - depth));
        const coal = Math.hypot(x - hillX, z - hillZ) < 8.4;
        for (let y = bottom; y <= top; y++) {
          let id;
          if (y === top) id = AIR;
          if (y === top) id = coal ? (rand() < 0.75 ? ID.CINDER : ID.BASALT) : ID.GRASS;
          else if (y > top - 4) id = coal && rand() < 0.4 ? ID.CINDER : ID.LOAM;
          else if (y > bottom + 3) id = ID.STONE;
          else id = ID.BASALT;
          this.blocks[(x * H + y) * D + z] = id;
        }
      }
    }

    // --- cave system -------------------------------------------------
    const caveAngle = angles[0] + 0.85;
    const caveDist = RIM * 0.30;
    const caveX = Math.round(CX + Math.cos(caveAngle) * caveDist);
    const caveZ = Math.round(CZ + Math.sin(caveAngle) * caveDist);
    const caveTop = this.top[caveX * D + caveZ];
    const caveY = Math.max(13, caveTop - 13);
    this.cave = { x: caveX, y: caveY, z: caveZ, radius: 7 };

    for (let x = caveX - 8; x <= caveX + 8; x++) {
      for (let y = caveY - 6; y <= caveY + 6; y++) {
        for (let z = caveZ - 8; z <= caveZ + 8; z++) {
          const e = ((x - caveX) / 7.2) ** 2 + ((y - caveY) / 4.6) ** 2 + ((z - caveZ) / 7.2) ** 2;
          if (e < 1) this.blocks[(x * H + y) * D + z] = AIR;
        }
      }
    }
    // crystal lining
    for (let x = caveX - 9; x <= caveX + 9; x++) {
      for (let y = caveY - 8; y <= caveY + 8; y++) {
        for (let z = caveZ - 9; z <= caveZ + 9; z++) {
          if (this.get(x, y, z) !== AIR) continue;
          let touch = false;
          for (const [ox, oy, oz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
            const n = this.get(x + ox, y + oy, z + oz);
            if (n === ID.STONE || n === ID.BASALT) { touch = true; break; }
          }
          if (touch && hash2(x * 7 + y, z * 11 + y, seed + 5) < 0.62) {
            this.blocks[(x * H + y) * D + z] = ID.CRYSTAL;
          }
        }
      }
    }
    // stalactites and crystal shards inside
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2, r = 1.5 + rand() * 5;
      const x = Math.round(caveX + Math.cos(a) * r);
      const z = Math.round(caveZ + Math.sin(a) * r);
      const tall = 1 + ((rand() * 3) | 0);
      const up = rand() < 0.5 ? 1 : -1;
      for (let k = 0; k < tall; k++) {
        if (this.get(x, caveY + k * up, z) === AIR) this.blocks[(x * H + (caveY + k * up)) * D + z] = ID.CRYSTAL;
      }
    }

    // --- a walkable ramp from the surface into the geode ---------------
    const outX = caveX - CX, outZ = caveZ - CZ;
    const olen = Math.hypot(outX, outZ) || 1;
    let rampX = caveX + (outX / olen) * 3;
    let rampZ = caveZ + (outZ / olen) * 3;
    for (let step = 0; step < 22; step++) {
      const yy = caveY + 2 + step;
      // Stop where the stair breaks the surface, so no step is left floating
      // in open air above the grass.
      if (yy > this.surface(Math.round(rampX), Math.round(rampZ)) - 1) break;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          for (let oy = 0; oy <= 2; oy++) {
            const px = Math.round(rampX + ox), pz = Math.round(rampZ + oz), py = yy + oy;
            if (px > 0 && px < W - 1 && pz > 0 && pz < D - 1 && py < H) {
              this.blocks[(px * H + py) * D + pz] = AIR;
            }
          }
        }
      }
      // step ledges keep it climbable
      const lx = Math.round(rampX + (step % 2 ? 1 : -1));
      const lz = Math.round(rampZ);
      if (this.get(lx, yy - 1, lz) === AIR && this.get(lx, yy - 2, lz) !== AIR) {
        this.set(lx, yy - 1, lz, ID.STONE);
      }
      rampX += (outX / olen) * 0.95;
      rampZ += (outZ / olen) * 0.95;
    }
    // crystal rim at the entrance
    const ex = Math.round(rampX), ez = Math.round(rampZ);
    const ey = this.surface(ex, ez);
    for (let i = 0; i < 10; i++) {
      const a = rand() * Math.PI * 2, r = 1 + rand() * 3;
      const px = Math.round(ex + Math.cos(a) * r), pz = Math.round(ez + Math.sin(a) * r);
      if (this.get(px, ey + 1, pz) === AIR && rand() < 0.7) this.blocks[(px * H + ey + 1) * D + pz] = ID.CRYSTAL;
    }

    // --- ore veins and seed stones -------------------------------------
    for (let i = 0; i < 90; i++) {
      const x = 8 + ((rand() * (W - 16)) | 0);
      const z = 8 + ((rand() * (D - 16)) | 0);
      if (this.top[x * D + z] < 0) continue;
      const y = 6 + ((rand() * (this.top[x * D + z] - 8)) | 0);
      if (this.get(x, y, z) !== ID.STONE) continue;
      const n = 2 + ((rand() * 4) | 0);
      let px = x, py = y, pz = z;
      for (let k = 0; k < n; k++) {
        if (this.get(px, py, pz) === ID.STONE) this.blocks[(px * H + py) * D + pz] = ID.GLIMMER;
        px += ((rand() * 3) | 0) - 1;
        py += ((rand() * 3) | 0) - 1;
        pz += ((rand() * 3) | 0) - 1;
      }
    }
    for (let i = 0; i < 58; i++) {
      const x = 8 + ((rand() * (W - 16)) | 0);
      const z = 8 + ((rand() * (D - 16)) | 0);
      if (this.top[x * D + z] < 0) continue;
      const y = 6 + ((rand() * (this.top[x * D + z] - 8)) | 0);
      if (this.get(x, y, z) === ID.STONE) this.blocks[(x * H + y) * D + z] = ID.SEEDSTONE;
    }
    // cinder veins under the hill
    for (let i = 0; i < 70; i++) {
      const a = rand() * Math.PI * 2, r = rand() * 7;
      const x = Math.round(hillX + Math.cos(a) * r);
      const z = Math.round(hillZ + Math.sin(a) * r);
      const top = this.top[x * D + z];
      if (top < 0) continue;
      const y = top - 2 - ((rand() * 8) | 0);
      if (this.get(x, y, z) === ID.STONE) this.blocks[(x * H + y) * D + z] = ID.CINDER;
    }

    // --- shrines ------------------------------------------------------
    this.buildHearth(angles[0], RIM * 0.36, rand);
    this.buildLanternWalk(angles[1], RIM * 0.56, rand);
    this.buildCrystalSpire(angles[2], RIM * 0.68, rand);
    this.buildSpan(angles[3], RIM * 0.80, rand);
    this.buildCairn(hillX, hillZ, rand);

    // --- spawn & clear a little breathing room ------------------------
    const sx = Math.round(CX), sz = Math.round(CZ);
    const sy = Math.max(this.top[sx * D + sz] + 1, this.surface(sx, sz) + 1);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = 0; dy < 4; dy++) {
          const x = sx + dx, z = sz + dz;
          if (this.get(x, sy + dy, z) !== AIR) this.blocks[(x * H + (sy + dy)) * D + z] = AIR;
        }
      }
    }
    this.spawn = [sx + 0.5, sy, sz + 0.5];
    this.hill = { x: hillX, y: this.top[hillX * D + hillZ] + 1, z: hillZ };
  }

  ground(x, z) {
    const t = this.topAt(x, z);
    if (t >= 0) return t + 1;
    return this.surface(x, z) + 1;
  }

  flattenFloor(x, z, y) {
    for (let yy = Math.max(0, this.surface(x, z) + 1); yy < y; yy++) {
      if (this.get(x, yy, z) === AIR) this.set(x, yy, z, ID.STONE);
    }
  }

  clearBox(x, y, z, rx, ry, rz) {
    for (let dx = -rx; dx <= rx; dx++) {
      for (let dy = 0; dy <= ry; dy++) {
        for (let dz = -rz; dz <= rz; dz++) this.set(x + dx, y + dy, z + dz, AIR);
      }
    }
  }

  addSite(site) {
    this.sites.push(site);
    this.protected.add(`${site.marker[0]},${site.marker[1]},${site.marker[2]}`);
  }

  /* ---------------------------- shrines ----------------------------- */

  buildHearth(angle, radius, rand) {
    const x = Math.round(CX + Math.cos(angle) * radius);
    const z = Math.round(CZ + Math.sin(angle) * radius);
    const y = this.ground(x, z);
    const R = 4;
    for (let dx = -R; dx <= R; dx++) {
      for (let dz = -R; dz <= R; dz++) {
        const px = x + dx, pz = z + dz;
        if (this.top[px * D + pz] < 0) continue;
        this.flattenFloor(px, pz, y);
        this.set(px, y - 1, pz, (dx === -R || dx === R || dz === -R || dz === R) ? ID.STONE : ID.PLANK);
        for (let h = 0; h < 5; h++) this.set(px, y + h, pz, AIR);
      }
    }
    // ruined walls
    for (let dx = -R; dx <= R; dx++) {
      for (let dz = -R; dz <= R; dz++) {
        const edge = Math.abs(dx) === R || Math.abs(dz) === R;
        if (!edge) continue;
        const corner = Math.abs(dx) === R && Math.abs(dz) === R;
        const h = corner ? 4 : 1 + ((rand() * 3) | 0);
        for (let yy = 0; yy < h; yy++) {
          const id = yy === h - 1 && !corner ? ID.BARK : ID.PLANK;
          this.set(x + dx, y + yy, z + dz, id);
        }
      }
    }
    // half a roof
    for (let dx = -R; dx <= R; dx++) {
      for (let dz = -R; dz <= R; dz++) {
        if (rand() < 0.42) this.set(x + dx, y + 4, z + dz, ID.ROOF);
      }
    }
    this.set(x - 3, y + 1, z - 3, ID.LANTERN);
    this.set(x + 3, y + 1, z + 3, ID.LANTERN);
    this.set(x + 3, y + 1, z - 3, ID.BLOOM);
    this.set(x, y - 1, z, ID.PLANTER);
    this.addSite({
      id: 'hearth', name: 'The Hearth', blurb: 'wake the ruined house',
      pos: [x + 0.5, y, z + 0.5], marker: [x, y - 1, z], radius: 5,
    });
  }

  buildLanternWalk(angle, radius, rand) {
    const x = Math.round(CX + Math.cos(angle) * radius);
    const z = Math.round(CZ + Math.sin(angle) * radius);
    const y = this.ground(x, z);
    const tx = -Math.sin(angle), tz = Math.cos(angle);
    const posts = [];
    for (let i = -5; i <= 5; i++) {
      const px = Math.round(x + tx * i), pz = Math.round(z + tz * i);
      if (this.top[px * D + pz] < 0) continue;
      this.flattenFloor(px, pz, y);
      this.set(px, y - 1, pz, ID.PLANTER);
      this.clearBox(px, y, pz, 0, 3, 0);
      if (i === -4 || i === 0 || i === 4) posts.push([px, pz]);
    }
    for (const [px, pz] of posts) {
      this.set(px + (tx > 0 ? 1 : -1), y, pz, ID.BARK);
      this.set(px + (tx > 0 ? 1 : -1), y + 1, pz, ID.BARK);
      this.set(px + (tx > 0 ? 1 : -1), y + 2, pz, ID.LANTERN);
    }
    this.set(x, y - 1, z, ID.PLANTER);
    this.addSite({
      id: 'lanterns', name: 'The Lantern Walk', blurb: 'light the old path',
      pos: [x + 0.5, y, z + 0.5], marker: [x, y - 1, z], radius: 5,
    });
  }

  buildCrystalSpire(angle, radius, rand) {
    const x = Math.round(CX + Math.cos(angle) * radius);
    const z = Math.round(CZ + Math.sin(angle) * radius);
    const y = this.ground(x, z);
    // mound
    for (let dx = -5; dx <= 5; dx++) {
      for (let dz = -5; dz <= 5; dz++) {
        const d = Math.hypot(dx, dz);
        if (d > 5.2) continue;
        const px = x + dx, pz = z + dz;
        const lift = d < 2.4 ? 2 : d < 4 ? 1 : 0;
        for (let h = 0; h <= lift; h++) this.set(px, y + h - 1, pz, h === lift ? ID.BASALT : ID.STONE);
        for (let h = lift; h < 6; h++) this.set(px, y + h, pz, AIR);
      }
    }
    const base = y;
    const height = 18;
    for (let h = 0; h < height; h++) {
      const t = h / height;
      const r = 3.9 * Math.pow(1 - t, 0.82) + 0.7;
      for (let dx = -5; dx <= 5; dx++) {
        for (let dz = -5; dz <= 5; dz++) {
          const d = Math.hypot(dx, dz);
          if (Math.abs(d - r) < 0.72) this.set(x + dx, base + h, z + dz, ID.CRYSTAL);
          else if (d < r - 0.72) this.set(x + dx, base + h, z + dz, AIR);
        }
      }
    }
    // cap + inner floor
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      if (Math.hypot(dx, dz) <= 1.6) this.set(x + dx, base + height, z + dz, ID.CRYSTAL);
      this.set(x + dx, base, z + dz, ID.BASALT);
    }
    this.set(x, base + height + 1, z, ID.CRYSTAL);
    // doorway facing the island centre
    const inX = CX - x, inZ = CZ - z;
    const ia = Math.atan2(inZ, inX);
    for (let da = -0.34; da <= 0.34; da += 0.11) {
      for (let h = 1; h <= 3; h++) {
        for (let r = 2.8; r <= 4.4; r += 0.4) {
          const px = Math.round(x + Math.cos(ia + da) * r);
          const pz = Math.round(z + Math.sin(ia + da) * r);
          this.set(px, base + h, pz, AIR);
        }
      }
    }
    this.set(x, base - 1, z, ID.PLANTER);
    this.set(x + 3, base + 1, z + 2, ID.BLOOM);
    this.addSite({
      id: 'crystal', name: 'The Giant Crystal', blurb: 'bloom the geode\u2019s heart',
      pos: [x + 0.5, base, z + 0.5], marker: [x, base - 1, z], radius: 5.5,
    });
  }

  buildSpan(angle, radius, rand) {
    const x = Math.round(CX + Math.cos(angle) * radius);
    const z = Math.round(CZ + Math.sin(angle) * radius);
    const y = this.ground(x, z);
    const dx = Math.cos(angle), dz = Math.sin(angle);
    let endX = x, endZ = z;
    for (let i = -2; i <= 9; i++) {
      const cx = Math.round(x + dx * i * 1.05);
      const cz = Math.round(z + dz * i * 1.05);
      const px = Math.round(-dz), pz = Math.round(dx);
      for (let w = -1; w <= 1; w++) {
        const bx = cx + px * w, bz = cz + pz * w;
        if (i < 3) {
          this.flattenFloor(bx, bz, y);
          this.set(bx, y - 1, bz, ID.STONE);
        } else {
          this.set(bx, y - 1, bz, ID.PLANK);
          if (w === 0) this.set(bx, y - 2, bz, ID.BARK);
        }
        this.set(bx, y, bz, AIR);
        this.set(bx, y + 1, bz, AIR);
        this.set(bx, y + 2, bz, AIR);
      }
      if (i % 3 === 0 && i < 7) {
        this.set(cx + px * 2, y, cz + pz * 2, ID.BARK);
        this.set(cx + px * 2, y + 1, cz + pz * 2, ID.LANTERN);
      }
      endX = cx; endZ = cz;
    }
    // a small broken landing
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) this.set(endX + ox, y - 1, endZ + oz, ID.PLANK);
    }
    this.set(endX, y - 1, endZ, ID.PLANTER);
    this.addSite({
      id: 'span', name: 'The Broken Span', blurb: 'grow the bridge across the void',
      pos: [endX + 0.5, y, endZ + 0.5], marker: [endX, y - 1, endZ], radius: 4.5,
    });
  }

  buildCairn(x, z, rand) {
    const y = this.ground(x, z);
    this.clearBox(x, y, z, 3, 4, 3);
    this.set(x, y - 1, z, ID.PLANTER);
    for (let h = 0; h < 3; h++) {
      this.set(x + 2, y - 1 + h, z, ID.BASALT);
      this.set(x + 2, y - 1 + h, z + 1, ID.BASALT);
    }
    this.set(x + 2, y + 2, z, ID.LANTERN);
    this.set(x - 2, y - 1, z + 1, ID.BLOOM);
    this.addSite({
      id: 'cairn', name: 'The Coal Crown', blurb: 'crown the cinder hill',
      pos: [x + 0.5, y, z + 0.5], marker: [x, y - 1, z], radius: 5,
    });
  }
}

/* ---------------- distant islands, for depth in the sky ---------------- */

export function makeFloater(seed, radius, height) {
  const rand = mulberry32(seed);
  const w = radius * 2 + 3;
  const d = w;
  const h = height;
  const blocks = new Uint8Array(w * h * d);
  const cx = (w - 1) / 2, cz = (d - 1) / 2;
  const set = (x, y, z, id) => {
    if (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= d) return;
    blocks[(x * h + y) * d + z] = id;
  };
  const get = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= d) ? 0 : blocks[(x * h + y) * d + z];
  for (let x = 0; x < w; x++) {
    for (let z = 0; z < d; z++) {
      const dist = Math.hypot(x - cx, z - cz);
      const rim = radius * (0.82 + 0.2 * vnoise(Math.cos(x * 0.7) * 2, Math.sin(z * 0.7) * 2, seed));
      if (dist > rim) continue;
      const dd = dist / radius;
      const top = Math.round(height * 0.62 - 3 * dd * dd + (vnoise(x * 0.5, z * 0.5, seed + 3) - 0.5) * 2);
      const bottom = Math.max(1, Math.round(top - (3 + 9 * (1 - dd) + (vnoise(x, z, seed + 9) - 0.5) * 2)));
      for (let y = bottom; y <= top; y++) {
        let id = ID.STONE;
        if (y === top) id = ID.GRASS;
        else if (y > top - 3) id = ID.LOAM;
        else if (y < bottom + 2) id = ID.BASALT;
        set(x, y, z, id);
      }
      if (rand() < 0.05 && get(Math.round(x), top + 1, Math.round(z)) === 0) {
        set(Math.round(x), top + 1, Math.round(z), ID.CRYSTAL);
      }
    }
  }
  return { w, h, d, blocks };
}
