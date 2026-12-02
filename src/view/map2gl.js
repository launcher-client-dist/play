// The map's cubes on a canvas of their own (world/map2.js has the rules and builds each chunk's mesh): one small WebGL
// program, a mesh per chunk kept on the graphics card, drawn for a view and a level. The big map and the minimap share
// it: each asks for a picture and copies it onto its own 2D canvas. Without WebGL or the assets site's cells it is not
// ready and the page keeps its flat map.

import * as M from "../world/map2.js";

const VS = `
attribute vec3 aPos; attribute float aTop; attribute vec4 aCol;
uniform mat4 uM; uniform vec3 uOff, uGrade, uSide, uLift; uniform vec2 uBand;
varying vec3 vCol;
void main() {
  vec3 c = aCol.rgb * uGrade;
  float lit = step(uBand.x, aTop) * step(aTop, uBand.y);
  c += lit * dot(aCol.rgb, vec3(0.299, 0.587, 0.114)) * uLift;
  vCol = c * (aCol.a > 0.5 ? vec3(aCol.a) : uSide);
  gl_Position = uM * vec4(aPos + uOff, 1.0);
}`;
const FS = `precision mediump float; varying vec3 vCol; void main() { gl_FragColor = vec4(vCol, 1.0); }`;
const BUILD_MS = 5;       // mesh building a frame
const KEEP = 1400;        // meshes kept (the widest view shows 841 chunks)

export class Map2Renderer {
  // store: world/map2.js's Map2Store (ready); phone: tops only past 5 chunks; slow: a weak device, 9 chunks around at most
  constructor(store, { slow = false, phone = false, canvas = document.createElement("canvas") } = {}) {
    this.store = store; this.slow = slow; this.phone = phone || slow; this.canvas = canvas;
    this.meshes = new Map();   // "a,b" -> {surface, vbo, tops, sides, topAt, sideAt, x0, z0, used} | {empty}
    this.frame = 0; this.sig = ""; this.pending = false;
    const gl = this.gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: true, preserveDrawingBuffer: true, powerPreference: "low-power" });
    if (!gl) return;
    canvas.addEventListener("webglcontextlost", (ev) => { ev.preventDefault(); this.lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { this.lost = false; this._setup(); });
    this._setup();
  }
  get ready() { return !!this.gl && !this.lost && !!this.prog && this.store.ready; }
  _setup() {
    const gl = this.gl;
    this.meshes.clear(); this.sig = "";
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    try {
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
      for (const [i, n] of ["aPos", "aTop", "aCol"].entries()) gl.bindAttribLocation(p, i, n);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      this.prog = p;
      this.u = Object.fromEntries(["uM", "uOff", "uGrade", "uSide", "uLift", "uBand"].map((n) => [n, gl.getUniformLocation(p, n)]));
    } catch (e) { console.warn("map2 shader:", e.message); this.prog = null; }
  }
  _mesh(a, b, surface) {
    const k = `${a},${b}`;
    let m = this.meshes.get(k);
    if (m && (m.none || m.surface === surface)) { m.used = this.frame; return m; }
    const ch = this.store.chunk(a, b);
    if (ch === undefined) { this.pending = true; return null; }
    if (ch && ch.n && performance.now() - this.t0 > BUILD_MS && this.built) { this.pending = true; return null; }
    if (m) this._free(m);
    if (!ch || !ch.n) { m = { empty: true, none: true, used: this.frame }; this.meshes.set(k, m); return m; }   // (no cells there at all)
    const gl = this.gl, g = M.buildMesh(ch, this.store.tiles, { surfaceOnly: surface });
    this.built++;
    const mk = (target, data) => { const o = gl.createBuffer(); gl.bindBuffer(target, o); gl.bufferData(target, data, gl.STATIC_DRAW); return o; };
    m = { surface, vbo: mk(gl.ARRAY_BUFFER, g.vertices), tops: mk(gl.ELEMENT_ARRAY_BUFFER, g.tops), sides: mk(gl.ELEMENT_ARRAY_BUFFER, g.sides),
      topAt: g.topAt, sideAt: g.sideAt, x0: g.x0, z0: g.z0, used: this.frame, empty: !g.cells };
    this.meshes.set(k, m);
    return m;
  }
  _free(m) { const gl = this.gl; for (const o of [m.vbo, m.tops, m.sides]) if (o) gl.deleteBuffer(o); }
  _prune() {
    if (this.meshes.size <= (this.slow ? KEEP / 3 : KEEP)) return;
    for (const [k, m] of this.meshes) if (m.used < this.frame - 2) { this._free(m); this.meshes.delete(k); }
  }
  // Draw a view: {w, h (the canvas's pixels), cx, cy, cz, cell, yaw, pitch}; o: {level, all (every layer), state(a, b) ->
  // 0 not drawn | 1 the cells above the light cut | 2 every cell, band: [low, high] the highlighted heights or null,
  // key: whatever else changes the picture}. -> true when the picture is whole (false: more chunks are on their way;
  // ask again next frame). The picture stays on this.canvas until the next draw.
  draw(v, o) {
    if (!this.ready) return false;
    const gl = this.gl, c = this.canvas, reach = Math.min(M.chunkReach(v), this.slow ? 9 : 40);
    const sig = [v.w, v.h, v.cx.toFixed(3), (v.cy || 0).toFixed(2), v.cz.toFixed(3), v.cell.toFixed(4), (v.yaw || 0).toFixed(2), v.pitch.toFixed(2), o.level, !!o.all,
      o.band ? o.band.map((n) => n.toFixed(2)).join(":") : "", o.key ?? "", this.store.version].join("|");
    if (sig === this.sig && !this.pending) return true;
    if (c.width !== v.w || c.height !== v.h) { c.width = v.w; c.height = v.h; }
    this.frame++; this.pending = false; this.t0 = performance.now(); this.built = 0;
    gl.viewport(0, 0, v.w, v.h);
    gl.clearColor(22 / 255, 13 / 255, 13 / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
    gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW);
    gl.useProgram(this.prog);
    gl.uniform3fv(this.u.uGrade, M.GRADE); gl.uniform3fv(this.u.uSide, M.SIDE); gl.uniform3fv(this.u.uLift, M.LIFT);
    const band = o.band || [1e6, -1e6];
    gl.uniform2f(this.u.uBand, band[0] * M.UNIT, band[1] * M.UNIT);
    for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
    const ca = Math.floor((Math.round(v.cx) + 8) / M.CHUNK), cb = Math.floor((Math.round(v.cz) + 8) / M.CHUNK);
    const sideReach = this.phone ? 5 : 99;
    // (one matrix from the centre chunk's corner for every chunk, each chunk's own corner added as whole numbers: two
    // chunks' shared edges land on the same pixels, no seam between them)
    const bx = ca * M.CHUNK - 8, bz = cb * M.CHUNK - 8;
    gl.uniformMatrix4fv(this.u.uM, false, M.clipMatrix(v, bx, bz));
    for (let b = cb - reach; b <= cb + reach; b++) for (let a = ca - reach; a <= ca + reach; a++) {
      const st = o.state(a, b);
      if (!st) continue;
      const m = this._mesh(a, b, st === 1);
      if (!m || m.empty) continue;
      const nt = M.drawCount(m.topAt, o.level, o.all), ns = Math.max(Math.abs(a - ca), Math.abs(b - cb)) > sideReach ? 0 : M.drawCount(m.sideAt, o.level, o.all);
      if (!nt) continue;
      gl.uniform3f(this.u.uOff, (m.x0 - bx) * M.UNIT, 0, (m.z0 - bz) * M.UNIT);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
      gl.vertexAttribPointer(0, 3, gl.SHORT, false, M.STRIDE, 0);
      gl.vertexAttribPointer(1, 1, gl.SHORT, false, M.STRIDE, 6);
      gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, M.STRIDE, 8);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.tops); gl.drawElements(gl.TRIANGLES, nt, gl.UNSIGNED_SHORT, 0);
      if (ns) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.sides); gl.drawElements(gl.TRIANGLES, ns, gl.UNSIGNED_SHORT, 0); }
    }
    this._prune();
    this.sig = sig;
    return !this.pending;
  }
}

// the page's one renderer over the assets site's cells, or null (an older site, no WebGL): the flat map stays
export async function openMap2(assetsBase, opts = {}) {
  try {
    if (typeof DecompressionStream !== "function") return null;   // (the packs are stored gzipped)
    const store = await new M.Map2Store(assetsBase).init();
    const r = new Map2Renderer(store, opts);
    return r.gl && r.prog ? r : null;
  } catch (e) { console.warn("map2:", e.message); return null; }
}
