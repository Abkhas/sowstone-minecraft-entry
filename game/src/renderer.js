// The whole picture: a procedural sky, chunked voxel meshes, shrine light
// beams, block-break particles and the mining highlight. WebGL2, no library.
import { buildAtlas } from './atlas.js';
import { CHUNK } from './world.js';
import { meshRegion } from './mesher.js';
import { perspective, lookAt, multiply, invert } from './math.js';

const WORLD_VS = `#version 300 es
in vec3 aPos;
in vec2 aUV;
in float aShade;
uniform mat4 uViewProj;
uniform vec3 uCam;
out vec2 vUV;
out float vShade;
out vec3 vWorld;
out float vDist;
void main() {
  vUV = aUV;
  vShade = aShade;
  vWorld = aPos;
  vDist = length(aPos - uCam);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const WORLD_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in float vShade;
in vec3 vWorld;
in float vDist;
uniform sampler2D uAtlas;
uniform vec3 uFogColor;
uniform vec3 uFogTint;
out vec4 outColor;
void main() {
  vec4 tex = texture(uAtlas, vUV);
  vec3 col = tex.rgb * vShade;
  float fog = 1.0 - exp(-vDist * vDist * 0.000042);
  // a little altitude haze: low and far blocks fade toward the horizon
  float depthTint = clamp((40.0 - vWorld.y) / 40.0, 0.0, 1.0) * 0.14;
  col = mix(col, uFogTint, depthTint);
  col = mix(col, uFogColor, clamp(fog, 0.0, 0.92));
  outColor = vec4(col, 1.0);
}`;

const SKY_VS = `#version 300 es
out vec2 vNdc;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vNdc = p * 2.0 - 1.0;
  gl_Position = vec4(vNdc, 1.0, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform mat4 uInvViewProj;
uniform vec3 uCam;
uniform vec3 uSun;
uniform float uTime;
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 13.1; a *= 0.5; }
  return v;
}

void main() {
  vec4 w = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(w.xyz / w.w - uCam);
  float y = dir.y;

  vec3 zenith = vec3(0.075, 0.13, 0.32);
  vec3 upper  = vec3(0.31, 0.42, 0.68);
  vec3 horizon= vec3(0.99, 0.75, 0.52);
  vec3 lower  = vec3(0.42, 0.40, 0.60);
  vec3 col = mix(horizon, upper, smoothstep(0.0, 0.30, y));
  col = mix(col, zenith, smoothstep(0.28, 0.92, y));
  col = mix(lower, col, smoothstep(-0.50, -0.02, y));

  float s = max(dot(dir, uSun), 0.0);
  col += vec3(1.0, 0.64, 0.34) * pow(s, 18.0) * 0.32;
  col += vec3(1.0, 0.86, 0.62) * pow(s, 260.0) * 0.9;
  col += vec3(1.0, 0.94, 0.78) * pow(s, 3200.0) * 3.0;

  // two cloud layers, drifting
  if (y > 0.008) {
    float t = (74.0 - uCam.y) / max(y, 0.045);
    vec2 p = uCam.xz + dir.xz * t;
    vec2 q = p * 0.0045 + vec2(uTime * 0.0035, uTime * 0.0012);
    float n = fbm(q * 3.1);
    float cloud = smoothstep(0.52, 0.78, n) * smoothstep(0.015, 0.20, y);
    vec2 q2 = p * 0.0021 + vec2(uTime * 0.0018, -uTime * 0.0007);
    float n2 = fbm(q2 * 5.0 + 4.0);
    cloud += smoothstep(0.60, 0.86, n2) * 0.45 * smoothstep(0.03, 0.30, y);
    vec3 cloudCol = mix(vec3(0.98, 0.80, 0.68), vec3(1.0, 0.95, 0.86), smoothstep(0.1, 0.6, y));
    col = mix(col, cloudCol, clamp(cloud, 0.0, 0.72) * 0.75);
  }

  // low sea of cloud under the island
  if (y < 0.02) {
    float t = (18.0 - uCam.y) / min(y, -0.02);
    vec2 p = uCam.xz + dir.xz * t;
    float n = fbm(p * 0.004 + vec2(uTime * 0.002, 0.0));
    float under = smoothstep(0.45, 0.85, n) * smoothstep(0.0, -0.5, y);
    col = mix(col, vec3(0.86, 0.80, 0.88), under * 0.55);
  }

  outColor = vec4(col, 1.0);
}`;

const PART_VS = `#version 300 es
in vec3 aPos;
in vec3 aColor;
in float aSize;
in float aAlpha;
uniform mat4 uViewProj;
uniform vec3 uCam;
out vec3 vColor;
out float vAlpha;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  float d = max(length(aPos - uCam), 1.0);
  gl_PointSize = clamp(aSize * 340.0 / d, 1.0, 56.0);
  vColor = aColor;
  vAlpha = aAlpha;
}`;

const PART_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
out vec4 outColor;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = dot(c, c);
  if (r > 1.0) discard;
  float a = (1.0 - r);
  outColor = vec4(vColor * a * vAlpha, a * vAlpha);
}`;

const LINE_VS = `#version 300 es
in vec3 aPos;
uniform mat4 uViewProj;
void main() { gl_Position = uViewProj * vec4(aPos, 1.0); }`;

const LINE_FS = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 outColor;
void main() { outColor = uColor; }`;

const BEAM_VS = `#version 300 es
in vec3 aPos;
in vec2 aUV;
in vec3 aColor;
in float aAlpha;
uniform mat4 uViewProj;
out vec2 vUV;
out vec3 vColor;
out float vAlpha;
void main() {
  vUV = aUV;
  vColor = aColor;
  vAlpha = aAlpha;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const BEAM_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in vec3 vColor;
in float vAlpha;
out vec4 outColor;
void main() {
  float x = abs(vUV.x - 0.5) * 2.0;
  float edge = pow(1.0 - x, 1.8);
  float vert = smoothstep(0.0, 0.12, vUV.y) * (1.0 - smoothstep(0.55, 1.0, vUV.y));
  float a = edge * vert * vAlpha;
  outColor = vec4(vColor * a, a);
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error('shader: ' + gl.getShaderInfoLog(sh) + '\n' + src.slice(0, 500));
  }
  return sh;
}

function program(gl, vs, fs, attribs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  const info = { program: p, attrib: {}, uniform: {} };
  for (const name of attribs) info.attrib[name] = gl.getAttribLocation(p, name);
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const u = gl.getActiveUniform(p, i);
    info.uniform[u.name] = gl.getUniformLocation(p, u.name);
  }
  return info;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true, alpha: false, depth: true,
      preserveDrawingBuffer: true, powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('SOWSTONE needs WebGL2 — try a current desktop Chrome.');
    this.gl = gl;
    this.chunks = new Map();
    this.floaters = [];
    this.beamVerts = new Float32Array(0);
    this.particleCount = 0;

    const atlas = buildAtlas();
    this.atlasTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.worldProg = program(gl, WORLD_VS, WORLD_FS, ['aPos', 'aUV', 'aShade']);
    this.skyProg = program(gl, SKY_VS, SKY_FS, []);
    this.partProg = program(gl, PART_VS, PART_FS, ['aPos', 'aColor', 'aSize', 'aAlpha']);
    this.lineProg = program(gl, LINE_VS, LINE_FS, ['aPos']);
    this.beamProg = program(gl, BEAM_VS, BEAM_FS, ['aPos', 'aUV', 'aColor', 'aAlpha']);

    this.skyVao = gl.createVertexArray();
    this.partVao = gl.createVertexArray();
    this.partBuf = gl.createBuffer();
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
    this.bindPartAttribs();
    gl.bindVertexArray(null);

    this.beamVao = gl.createVertexArray();
    this.beamBuf = gl.createBuffer();
    gl.bindVertexArray(this.beamVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.beamBuf);
    const bLayout = [[this.beamProg.attrib.aPos, 3], [this.beamProg.attrib.aUV, 2], [this.beamProg.attrib.aColor, 3], [this.beamProg.attrib.aAlpha, 1]];
    let off = 0;
    const stride = 9 * 4;
    for (const [loc, size] of bLayout) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
      off += size * 4;
    }
    gl.bindVertexArray(null);

    this.lineVao = gl.createVertexArray();
    this.lineBuf = gl.createBuffer();
    gl.bindVertexArray(this.lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    gl.enableVertexAttribArray(this.lineProg.attrib.aPos);
    gl.vertexAttribPointer(this.lineProg.attrib.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0.06, 0.08, 0.16, 1);
    this.sunDir = normalize([0.42, 0.30, -0.86]);
    this.resize();
  }

  bindPartAttribs() {
    const gl = this.gl;
    const layout = [[this.partProg.attrib.aPos, 3], [this.partProg.attrib.aColor, 3], [this.partProg.attrib.aSize, 1], [this.partProg.attrib.aAlpha, 1]];
    let off = 0;
    for (const [loc, size] of layout) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 8 * 4, off);
      off += size * 4;
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  setWorld(world) {
    const gl = this.gl;
    for (const chunk of this.chunks.values()) {
      gl.deleteBuffer(chunk.buffer);
      gl.deleteVertexArray(chunk.vao);
    }
    this.chunks.clear();
    const nx = Math.ceil(world.w / CHUNK);
    const ny = Math.ceil(world.h / CHUNK);
    const nz = Math.ceil(world.d / CHUNK);
    const get = (x, y, z) => world.get(x, y, z);
    for (let cx = 0; cx < nx; cx++) {
      for (let cy = 0; cy < ny; cy++) {
        for (let cz = 0; cz < nz; cz++) {
          this.buildChunk(`${cx},${cy},${cz}`, get, cx * CHUNK, cy * CHUNK, cz * CHUNK, CHUNK, CHUNK, CHUNK);
        }
      }
    }
  }

  buildChunk(key, get, ox, oy, oz, sx, sy, sz, translate) {
    const gl = this.gl;
    const verts = meshRegion(get, ox, oy, oz, sx, sy, sz);
    if (translate) {
      for (let i = 0; i < verts.length; i += 6) {
        verts[i] += translate[0]; verts[i + 1] += translate[1]; verts[i + 2] += translate[2];
      }
    }
    let entry = this.chunks.get(key);
    if (verts.length === 0) {
      if (entry) {
        gl.deleteBuffer(entry.buffer); gl.deleteVertexArray(entry.vao);
        this.chunks.delete(key);
      }
      return;
    }
    if (!entry) {
      entry = { buffer: gl.createBuffer(), vao: gl.createVertexArray(), count: 0 };
      this.chunks.set(key, entry);
      gl.bindVertexArray(entry.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
      const layout = [[this.worldProg.attrib.aPos, 3], [this.worldProg.attrib.aUV, 2], [this.worldProg.attrib.aShade, 1]];
      let off = 0;
      for (const [loc, size] of layout) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 6 * 4, off);
        off += size * 4;
      }
      gl.bindVertexArray(null);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    entry.count = verts.length / 6;
  }

  rebuildDirty(world) {
    const dirty = world.takeDirty();
    if (dirty.size === 0) return;
    const get = (x, y, z) => world.get(x, y, z);
    for (const key of dirty) {
      const [cx, cy, cz] = key.split(',').map(Number);
      if (cx < 0 || cy < 0 || cz < 0) continue;
      if (cx * CHUNK >= world.w || cy * CHUNK >= world.h || cz * CHUNK >= world.d) continue;
      this.buildChunk(key, get, cx * CHUNK, cy * CHUNK, cz * CHUNK, CHUNK, CHUNK, CHUNK);
    }
  }

  addFloater(grid, offset) {
    const get = (x, y, z) => {
      if (x < 0 || y < 0 || z < 0 || x >= grid.w || y >= grid.h || z >= grid.d) return 0;
      return grid.blocks[(x * grid.h + y) * grid.d + z];
    };
    this.buildChunk('floater' + this.chunks.size, get, 0, 0, 0, grid.w, grid.h, grid.d, offset);
  }

  render({ camera, time, particles, highlight, beams, sun, fogColor }) {
    const gl = this.gl;
    const aspect = this.canvas.width / this.canvas.height;
    const proj = perspective((camera.fov * Math.PI) / 180, aspect, 0.08, 900);
    const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
    const fwd = [Math.sin(camera.yaw) * cp, sp, -Math.cos(camera.yaw) * cp];
    const eye = camera.pos;
    const view = lookAt(eye, [eye[0] + fwd[0], eye[1] + fwd[1], eye[2] + fwd[2]], [0, 1, 0]);
    const viewProj = multiply(proj, view);
    const invVP = invert(viewProj);
    if (sun) this.sunDir = sun;

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // sky
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.skyProg.program);
    gl.uniformMatrix4fv(this.skyProg.uniform.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(this.skyProg.uniform.uInvViewProj, false, invVP);
    gl.uniform3fv(this.skyProg.uniform.uCam, eye);
    gl.uniform3fv(this.skyProg.uniform.uSun, this.sunDir);
    gl.uniform1f(this.skyProg.uniform.uTime, time);
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);

    // world
    gl.useProgram(this.worldProg.program);
    gl.uniformMatrix4fv(this.worldProg.uniform.uViewProj, false, viewProj);
    gl.uniform3fv(this.worldProg.uniform.uCam, eye);
    if (fogColor) gl.uniform3f(this.worldProg.uniform.uFogColor, fogColor[0], fogColor[1], fogColor[2]);
    else gl.uniform3f(this.worldProg.uniform.uFogColor, 0.76, 0.80, 0.92);
    gl.uniform3f(this.worldProg.uniform.uFogTint, 0.96, 0.79, 0.68);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.worldProg.uniform.uAtlas, 0);
    for (const chunk of this.chunks.values()) {
      gl.bindVertexArray(chunk.vao);
      gl.drawArrays(gl.TRIANGLES, 0, chunk.count);
    }

    // shrine beams
    if (beams && beams.length) {
      const verts = [];
      const right = [view[0], view[4], view[8]];
      const up = [view[1], view[5], view[9]];
      for (const b of beams) {
        const w = b.width ?? 1.1;
        const hgt = b.height ?? 9;
        const corners = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
        for (const [sx, sy] of corners) {
          const x = b.x + right[0] * w * 0.5 * sx;
          const y = b.y + hgt * sy;
          const z = b.z + right[2] * w * 0.5 * sx;
          verts.push(x, y, z, (sx + 1) / 2, sy, b.color[0], b.color[1], b.color[2], b.alpha ?? 0.7);
        }
      }
      gl.bindVertexArray(this.beamVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.beamBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      gl.useProgram(this.beamProg.program);
      gl.uniformMatrix4fv(this.beamProg.uniform.uViewProj, false, viewProj);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, verts.length / 9);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // particles
    if (particles && particles.length) {
      const data = new Float32Array(particles.length * 8);
      let n = 0;
      for (const p of particles) {
        data[n++] = p.x; data[n++] = p.y; data[n++] = p.z;
        data[n++] = p.r; data[n++] = p.g; data[n++] = p.b;
        data[n++] = p.size; data[n++] = p.alpha;
      }
      gl.bindVertexArray(this.partVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.useProgram(this.partProg.program);
      gl.uniformMatrix4fv(this.partProg.uniform.uViewProj, false, viewProj);
      gl.uniform3fv(this.partProg.uniform.uCam, eye);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.drawArrays(gl.POINTS, 0, particles.length);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // selected block outline
    if (highlight) {
      const x = highlight.x, y = highlight.y, z = highlight.z;
      const e = 0.004;
      const a = [[x - e, y - e, z - e], [x + 1 + e, y - e, z - e], [x + 1 + e, y + 1 + e, z - e], [x - e, y + 1 + e, z - e],
        [x - e, y - e, z + 1 + e], [x + 1 + e, y - e, z + 1 + e], [x + 1 + e, y + 1 + e, z + 1 + e], [x - e, y + 1 + e, z + 1 + e]];
      const edges = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
      const verts = [];
      for (const i of edges) verts.push(a[i][0], a[i][1], a[i][2]);
      gl.bindVertexArray(this.lineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      gl.useProgram(this.lineProg.program);
      gl.uniformMatrix4fv(this.lineProg.uniform.uViewProj, false, viewProj);
      gl.uniform4f(this.lineProg.uniform.uColor, 1.0, 0.93, 0.75, 0.85);
      gl.drawArrays(gl.LINES, 0, 24);
    }

    gl.bindVertexArray(null);
  }
}

function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
