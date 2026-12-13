// The aim strip drawn while a line spell is aimed (world/aim.js holds the rule): a flat band, the spell's own width and
// length, at the height of the character's position. Its texture is the desktop's 8 x 8 picture of one diagonal line
// (light grey-blue, the rest clear), tiled across and along by the spell's own numbers, drawn crisp and cut where it is
// clear: rows of diagonal dashes; along both long sides a line one screen pixel wide. As on the desktop it shows over the
// world's walls and blocks (a band at the waist would otherwise hide in every trench), in the texture's own colour.
import * as THREE from "three";
import { GRID_MARK, GRID_RGB, STRIP_RGB, STRIP_TEX, stripCorners } from "../world/aim.js";

// the texture: an 8 x 8 picture with one diagonal line (from its bottom left to its top right), the rest clear
export function stripTexture() {
  const n = STRIP_TEX, data = new Uint8Array(n * n * 4);
  for (let row = 0; row < n; row++) data.set([...STRIP_RGB, 255], (row * n + row) * 4);   // (row 0 is the texture's bottom: v = 0)
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.LinearSRGBColorSpace;   // (the page draws colours as they are: its pixels are these)
  t.needsUpdate = true;
  return t;
}

// the material: the texture cut where it is clear, and the two side lines (where the band's own across coordinate,
// 0 on one side and 1 on the other, is within a screen pixel of a side)
export function stripMaterial() {
  const m = new THREE.MeshBasicMaterial({ map: stripTexture(), alphaTest: 0.5, side: THREE.DoubleSide, transparent: true,
    depthTest: false, depthWrite: false });
  const rgb = STRIP_RGB.map((c) => (c / 255).toFixed(4)).join(", ");
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aSide;\nvarying float vSide;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSide = aSide;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSide;")
      .replace("#include <map_fragment>", `#include <map_fragment>
      { float px = min(vSide, 1.0 - vSide) / max(fwidth(vSide), 1e-6); if (px < 1.0) diffuseColor = vec4(${rgb}, 1.0); }`);
  };
  m.customProgramCacheKey = () => "aim-strip";
  return m;
}

export class AimStrip {
  // view: view/scene.js (addWorld: an object in game axes)
  constructor(view) {
    this.view = view;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(8), 2));
    g.setAttribute("aSide", new THREE.BufferAttribute(new Float32Array([1, 0, 0, 1]), 1));   // (the corners' order: world/aim.js stripCorners)
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.mesh = new THREE.Mesh(g, stripMaterial());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;   // (over the world, under the page's marks drawn after it)
    this.mesh.visible = false;
    this.added = false;
    this.last = null;
  }
  // shown from `me` (the character's position) toward `at` (a ground point) at height y (game axes)
  show(me, at, strip, y) {
    if (!this.added && this.view?.addWorld) { this.view.addWorld(this.mesh); this.added = true; }
    const c = stripCorners(me, at, strip), pos = this.mesh.geometry.attributes.position, uv = this.mesh.geometry.attributes.uv;
    c.forEach((p, i) => { pos.setXYZ(i, p.x, y, p.z); uv.setXY(i, p.u, p.v); });
    pos.needsUpdate = true;
    uv.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
    this.mesh.visible = true;
    this.last = { me: { x: me.x, z: me.z }, at: { x: at.x, z: at.z }, y, strip, corners: c };
  }
  hide() { this.mesh.visible = false; }
  get shown() { return this.mesh.visible; }
}

// The mark on the cell a spell is aimed at (world/aim.js GRID_MARK): a square ring and a filled square inside it, flat on
// the cell's ground, in the desktop's pale blue, shown over the world as the strip is.
export function gridMarkGeometry([outer, ring, inner] = GRID_MARK) {
  const quads = [
    [-outer, -outer, outer, -ring], [-outer, ring, outer, outer],   // (the ring's two long sides along x)
    [-outer, -ring, -ring, ring], [ring, -ring, outer, ring],       // (its two short sides between them)
    [-inner, -inner, inner, inner],                                 // (the filled square)
  ];
  const pos = [], idx = [];
  quads.forEach(([x0, z0, x1, z1], i) => {
    pos.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1);
    idx.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  return g;
}
export class GridMark {
  constructor(view) {
    this.view = view;
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false });
    m.color.setRGB(...GRID_RGB.map((c) => c / 255));
    this.mesh = new THREE.Mesh(gridMarkGeometry(), m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
    this.added = false;
    this.last = null;
  }
  // shown on the cell {x, y: its ground's top, z} (game axes)
  show(cell) {
    if (!this.added && this.view?.addWorld) { this.view.addWorld(this.mesh); this.added = true; }
    this.mesh.position.set(cell.x, cell.y + 0.02, cell.z);
    this.mesh.visible = true;
    this.last = { x: cell.x, y: cell.y, z: cell.z };
  }
  hide() { this.mesh.visible = false; }
  get shown() { return this.mesh.visible; }
}
