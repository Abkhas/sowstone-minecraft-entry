// Lightweight billboard particles: dust when a block breaks, gold when a seed
// is found, teal fire when a shrine blooms, and slow motes on the wind.
export class Particles {
  constructor() {
    this.items = [];
  }

  add(x, y, z, vx, vy, vz, life, size, color, gravity = 16, drag = 0.98) {
    this.items.push({ x, y, z, vx, vy, vz, life, max: life, size, color, gravity, drag });
  }

  burst(x, y, z, color, count = 14, speed = 3.2, size = 0.5, life = 0.9, gravity = 15) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = Math.random() * 0.9 + 0.1;
      const r = Math.random();
      this.add(
        x + (Math.random() - 0.5) * 0.7, y + (Math.random() - 0.5) * 0.7, z + (Math.random() - 0.5) * 0.7,
        Math.cos(a) * speed * r, up * speed * 0.9, Math.sin(a) * speed * r,
        life * (0.6 + Math.random() * 0.8), size * (0.6 + Math.random() * 0.9), color, gravity, 0.96,
      );
    }
  }

  sparkle(x, y, z, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      this.add(
        x, y, z,
        Math.cos(a) * 1.4, 1.2 + Math.random() * 1.8, Math.sin(a) * 1.4,
        0.9 + Math.random() * 0.8, 0.16 + Math.random() * 0.1, color, -1.2, 0.99,
      );
    }
  }

  update(dt) {
    const items = this.items;
    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i];
      p.life -= dt;
      if (p.life <= 0) { items.splice(i, 1); continue; }
      p.vy -= p.gravity * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
  }

  renderList() {
    return this.items.map((p) => ({
      x: p.x, y: p.y, z: p.z,
      r: p.color[0], g: p.color[1], b: p.color[2],
      size: p.size,
      alpha: Math.max(0, Math.min(1, p.life / p.max)),
    }));
  }
}
