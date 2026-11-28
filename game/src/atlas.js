// Every texture in SOWSTONE is painted here, pixel by pixel, into one atlas.
// No image files, no network: the island's whole look comes from this canvas.

export const TILE = 32;
export const ATLAS_TILES = 16;
export const ATLAS_SIZE = TILE * ATLAS_TILES;

export const TILES = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  LOAM: 2,
  STONE: 3,
  BASALT: 4,
  CINDER: 5,
  GLIMMER: 6,
  CRYSTAL: 7,
  PLANK: 8,
  BARK: 9,
  LANTERN: 10,
  BLOOM: 11,
  PLANTER: 12,
  SEEDSTONE: 13,
  ROOF: 14,
  BEACON: 15,
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fill(ctx, ox, oy, base, shades, rand, density = 0.62) {
  ctx.fillStyle = base;
  ctx.fillRect(ox, oy, TILE, TILE);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      if (rand() < density) {
        ctx.fillStyle = shades[(rand() * shades.length) | 0];
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
}

function pebble(ctx, ox, oy, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(ox + x, oy + y, w, h);
  ctx.fillRect(ox + x + 1, oy + y - 1, w - 2, 1);
}

function paintGrassTop(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#4e8a4c', ['#579a52', '#468046', '#3f7342', '#63a95a'], rand, 0.75);
  for (let i = 0; i < 16; i++) {
    const x = (rand() * TILE) | 0, y = (rand() * TILE) | 0;
    ctx.fillStyle = rand() < 0.4 ? '#8ed46f' : '#3a683e';
    ctx.fillRect(ox + x, oy + y, 1 + ((rand() * 2) | 0), 1);
  }
  for (let i = 0; i < 5; i++) {
    const x = 3 + ((rand() * 26) | 0), y = 3 + ((rand() * 26) | 0);
    ctx.fillStyle = '#e8c45e';
    ctx.fillRect(ox + x, oy + y, 1, 2);
    ctx.fillStyle = '#fff0b0';
    ctx.fillRect(ox + x, oy + y, 1, 1);
  }
}

function paintGrassSide(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#6b4a34', ['#75513a', '#614330', '#80593f'], rand, 0.6);
  const lip = 8;
  for (let x = 0; x < TILE; x++) {
    const h = lip + (((Math.sin(x * 0.9) + rand() * 1.6) | 0) % 3);
    for (let y = 0; y < h; y++) {
      ctx.fillStyle = y < 3 ? ['#579a52', '#4a8749', '#63a95a'][(rand() * 3) | 0] : ['#468046', '#3d7040'][(rand() * 2) | 0];
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
  for (let i = 0; i < 6; i++) {
    pebble(ctx, ox, oy, 2 + ((rand() * 26) | 0), 12 + ((rand() * 17) | 0), 2, 1, '#57402c');
  }
}

function paintLoam(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#6f4d36', ['#7b573d', '#654530', '#845d42', '#5c3f2c'], rand, 0.7);
  for (let i = 0; i < 9; i++) {
    pebble(ctx, ox, oy, (rand() * 28) | 0, (rand() * 28) | 0, 2 + ((rand() * 3) | 0), 1 + ((rand() * 2) | 0), '#8d6a4d');
  }
}

function paintStone(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#8b8d96', ['#95979f', '#81838d', '#9fa1a8', '#767882'], rand, 0.55);
  // a couple of hairline cracks
  for (let c = 0; c < 2; c++) {
    let x = 4 + ((rand() * 22) | 0), y = 3 + ((rand() * 10) | 0);
    for (let s = 0; s < 12; s++) {
      ctx.fillStyle = '#6a6c76';
      ctx.fillRect(ox + x, oy + y, 1, 1);
      x += rand() < 0.6 ? 1 : 0;
      y += 1;
    }
  }
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = rand() < 0.5 ? '#a8aab1' : '#6f717b';
    ctx.fillRect(ox + ((rand() * TILE) | 0), oy + ((rand() * TILE) | 0), 2, 1);
  }
}

function paintBasalt(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#464a56', ['#50545f', '#3d414d', '#585c67', '#343846'], rand, 0.6);
  for (let x = 2; x < TILE; x += 7) {
    ctx.fillStyle = '#303440';
    ctx.fillRect(ox + x, oy, 1, TILE);
    ctx.fillStyle = '#5c606c';
    ctx.fillRect(ox + x + 1, oy, 1, TILE);
  }
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = '#6a6e7a';
    ctx.fillRect(ox + ((rand() * TILE) | 0), oy + ((rand() * TILE) | 0), 2, 1);
  }
}

function paintCinder(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#2a2b33', ['#33343d', '#22232a', '#3c3d47', '#1b1c22'], rand, 0.7);
  for (let c = 0; c < 3; c++) {
    let x = (rand() * TILE) | 0, y = (rand() * TILE) | 0;
    const len = 6 + ((rand() * 8) | 0);
    for (let s = 0; s < len; s++) {
      ctx.fillStyle = s % 3 === 0 ? '#ffb15a' : s % 3 === 1 ? '#ff7d3c' : '#c94f24';
      ctx.fillRect(ox + x, oy + y, 1, 1);
      x += (rand() * 3 | 0) - 1; y += rand() < 0.7 ? 1 : 0;
    }
  }
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = '#ffcf82';
    ctx.fillRect(ox + ((rand() * TILE) | 0), oy + ((rand() * TILE) | 0), 1, 1);
  }
}

function paintGlimmer(ctx, ox, oy, rand) {
  paintStone(ctx, ox, oy, rand);
  for (let c = 0; c < 4; c++) {
    const cx = 5 + ((rand() * 22) | 0), cy = 5 + ((rand() * 22) | 0);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = ['#9ff2ff', '#5bd5ee', '#d6fbff'][(rand() * 3) | 0];
      ctx.fillRect(ox + cx + ((rand() * 5) | 0) - 2, oy + cy + ((rand() * 5) | 0) - 2, 1, 1);
    }
    ctx.fillStyle = '#e9feff';
    ctx.fillRect(ox + cx, oy + cy, 2, 2);
  }
}

function paintCrystal(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#7c5fd3', ['#8f74e6', '#6b4fc2', '#a98cff', '#5c44b0'], rand, 0.5);
  // diagonal facets
  for (let f = 0; f < 6; f++) {
    const x0 = (rand() * TILE) | 0;
    const w = 3 + ((rand() * 7) | 0);
    const dir = rand() < 0.5 ? 1 : -1;
    for (let i = 0; i < TILE; i++) {
      const x = (x0 + i * dir + TILE) % TILE;
      const y = i;
      ctx.fillStyle = i % 5 === 0 ? '#d8c4ff' : f % 2 ? '#6fe3ff' : '#ff9bdc';
      ctx.fillRect(ox + x, oy + y, 1, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(ox + (x + 1) % TILE, oy + y, 1, 1);
    }
  }
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = '#f4ecff';
    ctx.fillRect(ox + ((rand() * TILE) | 0), oy + ((rand() * TILE) | 0), 1, 1);
  }
}

function paintPlank(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#a87443', ['#b47f4c', '#9a6839', '#c08a54', '#8d5f34'], rand, 0.45);
  for (let y = 7; y < TILE; y += 8) {
    ctx.fillStyle = '#7a5029';
    ctx.fillRect(ox, oy + y, TILE, 2);
    ctx.fillStyle = '#c8955f';
    ctx.fillRect(ox, oy + y + 2, TILE, 1);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#6a4524';
      ctx.fillRect(ox + ((rand() * 26) | 0), oy + y + 3 + ((rand() * 4) | 0), 2, 1);
    }
  }
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = '#5e3d21';
    ctx.fillRect(ox + ((rand() * 30) | 0), oy + ((rand() * 30) | 0), 1, 1);
  }
}

function paintBark(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#5c3f27', ['#6a4a2f', '#4f3520', '#735234', '#452d1b'], rand, 0.5);
  for (let x = 1; x < TILE; x += 4) {
    ctx.fillStyle = '#3d2816';
    ctx.fillRect(ox + x, oy, 1, TILE);
    ctx.fillStyle = '#7b5836';
    ctx.fillRect(ox + x + 2, oy, 1, TILE);
  }
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = '#8a6440';
    ctx.fillRect(ox + ((rand() * 30) | 0), oy + ((rand() * 30) | 0), 1, 2);
  }
}

function paintLantern(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#3a2c1e', ['#483626', '#2e2317', '#54402c'], rand, 0.4);
  // warm pane
  ctx.fillStyle = '#ffcf6e';
  ctx.fillRect(ox + 5, oy + 5, TILE - 10, TILE - 10);
  for (let y = 5; y < TILE - 5; y++) {
    for (let x = 5; x < TILE - 5; x++) {
      const d = Math.hypot(x - 16, y - 16) / 12;
      const warm = 1 - Math.min(1, d);
      ctx.fillStyle = `rgba(255, ${170 + warm * 70 | 0}, ${70 + warm * 110 | 0}, 1)`;
      if ((x + y) % 7 === 0 || (x * 3 + y) % 11 === 0) ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
  ctx.fillStyle = '#fff4c8';
  ctx.fillRect(ox + 13, oy + 13, 6, 6);
  ctx.fillStyle = '#2b2014';
  ctx.fillRect(ox + 4, oy + 14, TILE - 8, 3);
  ctx.fillRect(ox + 14, oy + 4, 3, TILE - 8);
  ctx.fillStyle = '#1d1610';
  ctx.fillRect(ox, oy, TILE, 3);
  ctx.fillRect(ox, oy + TILE - 3, TILE, 3);
  ctx.fillRect(ox, oy, 3, TILE);
  ctx.fillRect(ox + TILE - 3, oy, 3, TILE);
}

function paintBloom(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#1f3b36', ['#27463f', '#18302c', '#2e5148'], rand, 0.5);
  const petals = 5;
  for (let p = 0; p < petals; p++) {
    const a = (p / petals) * Math.PI * 2 - Math.PI / 2;
    for (let r = 4; r < 11; r++) {
      const x = 16 + Math.cos(a) * r, y = 16 + Math.sin(a) * r;
      ctx.fillStyle = r < 7 ? '#b9ffe9' : '#63e8c8';
      ctx.fillRect(ox + (x | 0), oy + (y | 0), 1, 1);
    }
  }
  ctx.fillStyle = '#fff6d6';
  ctx.fillRect(ox + 14, oy + 14, 5, 5);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = '#d9fff3';
    ctx.fillRect(ox + ((rand() * TILE) | 0), oy + ((rand() * TILE) | 0), 1, 2);
  }
}

function paintPlanter(ctx, ox, oy, rand) {
  paintStone(ctx, ox, oy, rand);
  for (let i = 0; i < TILE; i++) {
    for (let j = 0; j < TILE; j++) {
      const d = Math.hypot(i - 16, j - 16);
      if (d > 11 && d < 13) {
        ctx.fillStyle = '#4e7a52';
        ctx.fillRect(ox + i, oy + j, 1, 1);
      }
      if (d < 3) {
        ctx.fillStyle = '#c8a05a';
        ctx.fillRect(ox + i, oy + j, 1, 1);
      }
      if (d > 5 && d < 7 && (i + j) % 2 === 0) {
        ctx.fillStyle = 'rgba(180, 240, 200, 0.5)';
        ctx.fillRect(ox + i, oy + j, 1, 1);
      }
    }
  }
}

function paintSeedstone(ctx, ox, oy, rand) {
  paintStone(ctx, ox, oy, rand);
  for (let i = 0; i < 4; i++) {
    const x = 5 + ((rand() * 22) | 0), y = 5 + ((rand() * 22) | 0);
    ctx.fillStyle = '#8a5f22';
    ctx.fillRect(ox + x - 1, oy + y - 2, 5, 7);
    ctx.fillStyle = '#ffcf5a';
    ctx.fillRect(ox + x, oy + y - 1, 3, 5);
    ctx.fillStyle = '#fff0b4';
    ctx.fillRect(ox + x, oy + y - 1, 1, 2);
  }
}

function paintRoof(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#a8503f', ['#b45a48', '#944536', '#c46652', '#803a2d'], rand, 0.5);
  for (let row = 0; row < 4; row++) {
    const y = row * 8;
    const off = row % 2 ? 4 : 0;
    for (let x = -8; x < TILE; x += 9) {
      ctx.fillStyle = '#6d3125';
      ctx.fillRect(ox + x + off, oy + y + 7, 8, 1);
      ctx.fillStyle = '#d07a63';
      ctx.fillRect(ox + x + off, oy + y, 8, 1);
    }
  }
}

function paintBeacon(ctx, ox, oy, rand) {
  fill(ctx, ox, oy, '#f6f0d2', ['#fff8e0', '#efe5bd', '#ffeeb0'], rand, 0.5);
  for (let i = 0; i < TILE; i++) {
    const v = Math.abs(i - 16) / 16;
    ctx.fillStyle = `rgba(255, 205, 120, ${(1 - v) * 0.55})`;
    ctx.fillRect(ox + i, oy, 1, TILE);
  }
  ctx.fillStyle = '#ffd37a';
  ctx.fillRect(ox + 9, oy + 9, 14, 14);
  ctx.fillStyle = '#fffdf0';
  ctx.fillRect(ox + 13, oy + 13, 6, 6);
}

const PAINTERS = [
  paintGrassTop, paintGrassSide, paintLoam, paintStone,
  paintBasalt, paintCinder, paintGlimmer, paintCrystal,
  paintPlank, paintBark, paintLantern, paintBloom,
  paintPlanter, paintSeedstone, paintRoof, paintBeacon,
];

export function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < PAINTERS.length; i++) {
    const ox = (i % ATLAS_TILES) * TILE;
    const oy = Math.floor(i / ATLAS_TILES) * TILE;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, TILE, TILE);
    ctx.clip();
    PAINTERS[i](ctx, ox, oy, mulberry32(0x9E3779B9 ^ (i * 2654435761)));
    ctx.restore();
  }
  return canvas;
}

// A crisp little icon of one tile, for the hotbar.
export function tileIcon(index, size = 64) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const ox = (index % ATLAS_TILES) * TILE;
  const oy = Math.floor(index / ATLAS_TILES) * TILE;
  const atlas = tileIcon._atlas || (tileIcon._atlas = buildAtlas());
  g.drawImage(atlas, ox, oy, TILE, TILE, 0, 0, size, size);
  return c;
}
