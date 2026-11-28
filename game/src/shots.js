// Staged scenes for the entry's screenshots: ?shot=start|play|bloom|end&seed=N
// sets the world up in the state a real player would reach, then raises
// window.__shotReady once two frames have been drawn. Every pixel is still a
// render of the game's own code.
import { ID } from './blocks.js';

const SHOTS = ['cover', 'cave', 'play', 'bloom', 'end'];

export function readShot() {
  const name = new URLSearchParams(location.search).get('shot');
  return name && SHOTS.includes(name) ? name : null;
}

/** Whether the straight line from eye to target is free of solid blocks most of the way. */
function canSee(game, eye, target) {
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  for (let i = 3; i < 40; i++) {
    const t = i / 40;
    const x = Math.floor(eye[0] + dx * t);
    const y = Math.floor(eye[1] + dy * t);
    const z = Math.floor(eye[2] + dz * t);
    if (game.world.get(x, y, z) !== 0 && t < 0.6) return false;
  }
  return true;
}

/** Whether a pose has open ground around it (not the bottom of a hollow). */
function isOpen(game, px, pz, gy) {
  let walls = 0;
  let solid = 0;
  for (let a = 0; a < 8; a++) {
    const x = Math.round(px + Math.cos(a * 0.785) * 3);
    const z = Math.round(pz + Math.sin(a * 0.785) * 3);
    const s = game.world.surface(x, z);
    if (s > 5) solid++;
    if (s > gy + 2) walls++;
  }
  return walls <= 3 && solid >= 6;
}

/**
 * Stand near a shrine on real ground, looking at it, from the first direction
 * and distance with a clear line of sight. `aimY` is how high up the shrine to
 * look; return false when nothing worked.
 */
function poseAt(game, site, modes, distances, aimY, pitchOffset = 0.03) {
  const [cx, cz] = game.world.center;
  let rx = site.pos[0] - cx;
  let rz = site.pos[2] - cz;
  const len = Math.hypot(rx, rz) || 1;
  rx /= len;
  rz /= len;
  const dirs = {
    outward: [rx, rz],
    inward: [-rx, -rz],
    tangent: [-rz, rx],
    'tangent-': [rz, -rx],
  };

  const tryPose = (requireOpen) => {
    for (const mode of modes) {
      const dir = dirs[mode];
      if (!dir) continue;
      for (const dist of distances) {
        const px = Math.round(site.pos[0] + dir[0] * dist);
        const pz = Math.round(site.pos[2] + dir[1] * dist);
        // stay inside the rim: staged scenes must not stand over the void
        if (Math.hypot(px - cx, pz - cz) > 24.5) continue;
        const ground = game.world.surface(px, pz);
        const gy = ground + 1;
        if (ground < 5 || gy > game.world.h - 4) continue;
        if (game.world.get(px, gy, pz) !== 0 || game.world.get(px, gy + 1, pz) !== 0) continue;
        if (Math.abs(gy - site.pos[1]) > 9) continue;
        if (requireOpen && !isOpen(game, px, pz, gy)) continue;

        const eye = [px + 0.5, gy + 1.62, pz + 0.5];
        const target = [site.pos[0], site.pos[1] + aimY, site.pos[2]];
        if (aimY !== 0 && !canSee(game, eye, target)) continue;

        game.player.pos = [px + 0.5, gy, pz + 0.5];
        game.player.vel = [0, 0, 0];
        game.player.spawn = [...game.player.pos];
        const flat = Math.hypot(target[0] - eye[0], target[2] - eye[2]);
        game.player.yaw = Math.atan2(target[0] - eye[0], -(target[2] - eye[2]));
        game.player.pitch = Math.atan2(target[1] - eye[1], flat) + pitchOffset;
        return true;
      }
    }
    return false;
  };

  return tryPose(true) || tryPose(false);
}

/** Dig a small crater just ahead of the player, so the shot shows mining under way. */
function digAt(game) {
  const p = game.player.pos;
  const yaw = game.player.yaw;
  const fwd = [Math.sin(yaw), -Math.cos(yaw)];
  const right = [Math.cos(yaw), Math.sin(yaw)];
  const spots = [[2.4, -1.6], [2.9, 0.3], [2.0, 1.8], [3.4, -0.4]];
  for (const [f, r] of spots) {
    const x = Math.round(p[0] + fwd[0] * f + right[0] * r);
    const z = Math.round(p[2] + fwd[1] * f + right[1] * r);
    const y = game.world.surface(x, z);
    if (y < 1) continue;
    game.breakBlockAt(x, y, z);
  }
}

/** Lay three planks as a little step ahead, place-block work on show. */
function stepAt(game) {
  const p = game.player.pos;
  const yaw = game.player.yaw;
  const fwd = [Math.sin(yaw), -Math.cos(yaw)];
  const right = [Math.cos(yaw), Math.sin(yaw)];
  const spots = [[3.4, 2.4], [4.2, 2.4], [5.0, 2.4]];
  for (const [f, r] of spots) {
    const x = Math.round(p[0] + fwd[0] * f + right[0] * r);
    const z = Math.round(p[2] + fwd[1] * f + right[1] * r);
    const y = game.world.surface(x, z);
    if (y < 1 || game.world.get(x, y + 1, z) !== 0) continue;
    game.world.set(x, y + 1, z, ID.PLANK);
  }
  game.carried[ID.PLANK] = Math.max(0, game.carried[ID.PLANK] - 3);
}

/** Unit vector from a site toward the middle of the island. */
function towardCenter(site) {
  const dx = 40 - site.pos[0];
  const dz = 40 - site.pos[2];
  const l = Math.hypot(dx, dz) || 1;
  return [dx / l, dz / l];
}

/** The vine bridge runs outward from the span, ending in a crystal tower. */
function spanFarEnd(site) {
  const [sx, , sz] = site.pos;
  const [ix, iz] = towardCenter(site);
  let ex = sx, ez = sz;
  for (let i = 1; i <= 14; i++) {
    ex = Math.round(sx + ix * -i);
    ez = Math.round(sz + iz * -i);
  }
  return [ex, ez];
}

export function stageShot(game, name) {
  game.start({ lock: false });
  game.timeLeft = 15 * 60 - 172;
  game.seeds = 2;
  game.activePlant = { name: 'Sown Seed', state: 'carry it to a shrine' };
  game.carried[ID.PLANK] = 16;
  game.carried[ID.LANTERN] = 5;
  game.carried[ID.CRYSTAL] = 2;

  if (name === 'cover') {
    // Golden hour cover: three shrines awake, the 4th vine bridge growing,
    // the player mining a crystal seed on the garden past its tower.
    const order = game.bloom.ordered();
    for (let i = 0; i < 4; i++) game.bloom.plant(order[i]);
    game.seeds = 3;
    game.mined = 118;
    game.timeLeft = 15 * 60 - 284;
    game.carried[ID.CRYSTAL] = 4;
    game.carried[ID.SEEDSTONE] = 2;
    game.activePlant = { name: 'Vine Bridge', state: 'growing to the 4th beacon' };

    const site = game.world.sites.find((s) => s.id === 'span');
    if (site) {
      const [ex, ez] = spanFarEnd(site);
      const [ix, iz] = towardCenter(site);
      const gy = Math.round(site.pos[1]);
      // stand on the little floating garden beyond the tower, looking back
      // along the bridge toward the span's beacon
      const px = Math.round(ex + ix * -3.4);
      const pz = Math.round(ez + iz * -3.4);
      let fy = gy + 2;
      while (fy > 1 && game.world.get(px, fy, pz) === 0) fy--;
      const feet = fy + 1;
      game.player.pos = [px + 0.5, feet, pz + 0.5];
      game.player.vel = [0, 0, 0];
      const eye = [px + 0.5, feet + 1.62, pz + 0.5];
      const target = [ex + 0.5, gy + 1.4, ez + 0.5];
      game.player.yaw = Math.atan2(target[0] - eye[0], -(target[2] - eye[2]));
      game.player.pitch = Math.atan2(target[1] - eye[1], Math.hypot(target[0] - eye[0], target[2] - eye[2])) + 0.02;
      // the crystal block under the crosshair, and sparks from the pick
      game.pinnedHighlight = { x: ex, y: gy + 1, z: ez, nx: 0, ny: 1, nz: 0 };
      for (let k = 0; k < 3; k++) {
        game.particles.burst(ex + 0.5, gy + 1.6, ez + 0.5, [0.66, 0.52, 0.98], 10, 2.4, 0.4, 0.9, 2);
      }
    }
    return;
  }

  if (name === 'cave') {
    game.timeLeft = 15 * 60 - 512;
    game.seeds = 2;
    game.mined = 74;
    game.carried[ID.CRYSTAL] = 2;
    game.activePlant = { name: 'Crystal Geode', state: 'seeded · its heart is waking' };
    const c = game.world.cave;
    if (c) {
      // find a standable column inside the geode
      let stand = null;
      const offsets = [[4, 2], [4, -2], [-4, 2], [-4, -2], [3, 3], [-3, -3], [5, 0], [0, 5]];
      for (const [ox, oz] of offsets) {
        const px = c.x + ox, pz = c.z + oz;
        let fy = c.y + 1;
        while (fy > 1 && game.world.get(px, fy, pz) === 0) fy--;
        if (fy < 1) continue;
        if (game.world.get(px, fy + 1, pz) === 0 && game.world.get(px, fy + 2, pz) === 0) {
          stand = [px, fy + 1, pz];
          break;
        }
      }
      if (stand) {
        game.player.pos = [stand[0] + 0.5, stand[1], stand[2] + 0.5];
        game.player.vel = [0, 0, 0];
        const eye = [stand[0] + 0.5, stand[1] + 1.62, stand[2] + 0.5];
        // look across the hollow, a touch low, so the floor and far wall read
        const target = [c.x + 0.5, c.y - 0.8, c.z + 0.5];
        game.player.yaw = Math.atan2(target[0] - eye[0], -(target[2] - eye[2]));
        game.player.pitch = Math.atan2(target[1] - eye[1], Math.hypot(target[0] - eye[0], target[2] - eye[2])) - 0.04;
      }
    }
    return;
  }

  if (name === 'play') {
    const site = game.world.sites.find((s) => s.id === 'span');
    if (site) poseAt(game, site, ['inward', 'tangent', 'tangent-'], [11, 14, 8], 1.5, -0.06);
    digAt(game);
    stepAt(game);
    game.seeds = 2;
    game.hud.toast('a sown seed', true);
    return;
  }

  if (name === 'bloom') {
    const site = game.world.sites.find((s) => s.id === 'hearth');
    if (site) {
      const points = game.bloom.plant(site);
      game.seeds = 1;
      game.activePlant = { name: site.name, state: 'blooming · keep it growing' };
      for (const p of points) game.particles.sparkle(p[0], p[1], p[2], [0.55, 0.98, 0.86], 18);
      poseAt(game, site, ['tangent', 'outward', 'inward'], [14, 17, 11, 20], 3);
      game.hud.toast('The Hearth blooms', true);
    }
    return;
  }

  if (name === 'end') {
    for (const site of game.bloom.ordered()) game.bloom.plant(site);
    game.mined = 164;
    game.timeLeft = 8 * 60 + 46;
    // Aerial view of the whole island in bloom, behind the end card.
    const [cx, cz] = game.world.center;
    const angle = 2.15;
    game.player.pos = [cx + Math.sin(angle) * 50, 50, cz + Math.cos(angle) * 50];
    game.player.vel = [0, 0, 0];
    game.player.yaw = Math.atan2(cx - game.player.pos[0], -(cz - game.player.pos[2]));
    game.player.pitch = -0.29;
    game.finish(true);
  }
}
