import { isSolid } from './blocks.js';

const HALF = 0.32;
const HEIGHT = 1.8;
const EYE = 1.62;

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = [world.spawn[0], world.spawn[1], world.spawn[2]];
    this.spawn = [...this.pos];
    this.vel = [0, 0, 0];
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.bobPhase = 0;
    this.bob = 0;
    this.lastStep = 0;
  }

  eye() {
    return [this.pos[0], this.pos[1] + EYE + this.bob, this.pos[2]];
  }

  lookDir() {
    const cp = Math.cos(this.pitch);
    return [Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  }

  respawn() {
    this.pos = [...this.spawn];
    this.vel = [0, 0, 0];
    this.bob = 0;
  }

  collides(px, py, pz) {
    const x0 = Math.floor(px - HALF), x1 = Math.floor(px + HALF);
    const y0 = Math.floor(py + 0.02), y1 = Math.floor(py + HEIGHT - 0.02);
    const z0 = Math.floor(pz - HALF), z1 = Math.floor(pz + HALF);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          if (isSolid(this.world.get(x, y, z))) return true;
        }
      }
    }
    return false;
  }

  update(dt, move) {
    const speed = move.sprint ? 8.4 : 5.1;
    const fwdX = Math.sin(this.yaw), fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw), rightZ = Math.sin(this.yaw);
    let wx = fwdX * move.forward + rightX * move.strafe;
    let wz = fwdZ * move.forward + rightZ * move.strafe;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }

    const blend = 1 - Math.exp(-(this.onGround ? 16 : 4.5) * dt);
    this.vel[0] += (wx * speed - this.vel[0]) * blend;
    this.vel[2] += (wz * speed - this.vel[2]) * blend;
    this.vel[1] -= 26 * dt;
    if (this.vel[1] < -58) this.vel[1] = -58;

    if (move.jump && this.onGround) {
      this.vel[1] = 9.3;
      this.onGround = false;
    }

    this.moveHorizontal('x', this.vel[0] * dt);
    this.moveHorizontal('z', this.vel[2] * dt);

    this.onGround = false;
    const ny = this.pos[1] + this.vel[1] * dt;
    if (this.collides(this.pos[0], ny, this.pos[2])) {
      if (this.vel[1] < 0) this.onGround = true;
      this.vel[1] = 0;
    } else {
      this.pos[1] = ny;
    }

    const moving = Math.hypot(this.vel[0], this.vel[2]) > 0.6;
    if (moving && this.onGround) this.bobPhase += dt * (move.sprint ? 13 : 9.4);
    else this.bobPhase *= 0.9;
    this.bob = Math.sin(this.bobPhase) * 0.045 * (moving && this.onGround ? 1 : 0.2);

    if (this.pos[1] < -6) this.respawn();
  }

  moveHorizontal(axis, amount) {
    if (amount === 0) return;
    const nx = this.pos[0] + (axis === 'x' ? amount : 0);
    const nz = this.pos[2] + (axis === 'z' ? amount : 0);
    if (!this.collides(nx, this.pos[1], nz)) {
      this.pos[0] = nx; this.pos[2] = nz;
      return;
    }
    if (this.onGround || this.vel[1] <= 0) {
      for (const lift of [0.56, 1.03]) {
        if (!this.collides(nx, this.pos[1] + lift, nz) && !this.collides(this.pos[0], this.pos[1] + lift, this.pos[2])) {
          this.pos[0] = nx; this.pos[2] = nz; this.pos[1] += lift;
          return;
        }
      }
    }
    if (axis === 'x') this.vel[0] = 0; else this.vel[2] = 0;
  }
}
