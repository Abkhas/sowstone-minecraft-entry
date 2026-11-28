// Turns blocks into triangles: six faces per solid block, culled against
// neighbours, with per-vertex ambient occlusion baked into a shade value.
import { AIR, blockDef } from './blocks.js';
import { ATLAS_SIZE, ATLAS_TILES, TILE } from './atlas.js';

const FACES = [
  { n: [1, 0, 0], t1: [0, 1, 0], t2: [0, 0, 1], light: 0.80 },
  { n: [-1, 0, 0], t1: [0, 0, 1], t2: [0, 1, 0], light: 0.80 },
  { n: [0, 1, 0], t1: [1, 0, 0], t2: [0, 0, 1], light: 1.00 },
  { n: [0, -1, 0], t1: [0, 0, 1], t2: [1, 0, 0], light: 0.54 },
  { n: [0, 0, 1], t1: [1, 0, 0], t2: [0, 1, 0], light: 0.69 },
  { n: [0, 0, -1], t1: [0, 1, 0], t2: [1, 0, 0], light: 0.69 },
];

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const AO = [0.47, 0.66, 0.85, 1.0];

const PAD = 0.5 / ATLAS_SIZE;

function atlasUV(tileIndex) {
  const col = tileIndex % ATLAS_TILES;
  const row = Math.floor(tileIndex / ATLAS_TILES);
  const u0 = (col * TILE) / ATLAS_SIZE + PAD;
  const u1 = ((col + 1) * TILE) / ATLAS_SIZE - PAD;
  const v0 = (row * TILE) / ATLAS_SIZE + PAD;
  const v1 = ((row + 1) * TILE) / ATLAS_SIZE - PAD;
  return [u0, u1, v0, v1];
}

export function meshRegion(getBlock, ox, oy, oz, sx, sy, sz) {
  const verts = [];
  const solid = (x, y, z) => getBlock(x, y, z) !== AIR;

  for (let lx = 0; lx < sx; lx++) {
    for (let ly = 0; ly < sy; ly++) {
      for (let lz = 0; lz < sz; lz++) {
        const x = ox + lx, y = oy + ly, z = oz + lz;
        const id = getBlock(x, y, z);
        if (id === AIR) continue;
        const def = blockDef(id);
        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          const nx = x + face.n[0], ny = y + face.n[1], nz = z + face.n[2];
          if (solid(nx, ny, nz)) continue;

          const tileIndex = face.n[1] === 1 ? def.tiles[0] : face.n[1] === -1 ? def.tiles[2] : def.tiles[1];
          const [u0, u1, v0, v1] = atlasUV(tileIndex);

          const vx = [], vy = [], vz = [], uu = [], vv = [], sh = [];
          for (const [su, sv] of CORNERS) {
            const p1x = nx + face.t1[0] * su, p1y = ny + face.t1[1] * su, p1z = nz + face.t1[2] * su;
            const p2x = nx + face.t2[0] * sv, p2y = ny + face.t2[1] * sv, p2z = nz + face.t2[2] * sv;
            const s1 = solid(p1x, p1y, p1z) ? 1 : 0;
            const s2 = solid(p2x, p2y, p2z) ? 1 : 0;
            const sc = solid(p1x + face.t2[0] * sv, p1y + face.t2[1] * sv, p1z + face.t2[2] * sv) ? 1 : 0;
            const ao = (s1 && s2) ? 0 : 3 - (s1 + s2 + sc);

            const bx = x + 0.5 + face.n[0] * 0.5 + face.t1[0] * su * 0.5 + face.t2[0] * sv * 0.5;
            const by = y + 0.5 + face.n[1] * 0.5 + face.t1[1] * su * 0.5 + face.t2[1] * sv * 0.5;
            const bz = z + 0.5 + face.n[2] * 0.5 + face.t1[2] * su * 0.5 + face.t2[2] * sv * 0.5;

            vx.push(bx); vy.push(by); vz.push(bz);
            uu.push(u0 + (u1 - u0) * ((su + 1) / 2));
            vv.push(v0 + (v1 - v0) * ((sv + 1) / 2));
            sh.push(face.light * AO[ao]);
          }
          const order = [0, 1, 2, 0, 2, 3];
          for (const k of order) {
            verts.push(vx[k], vy[k], vz[k], uu[k], vv[k], sh[k]);
          }
        }
      }
    }
  }
  return new Float32Array(verts);
}
