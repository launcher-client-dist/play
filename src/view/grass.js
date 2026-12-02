// The desktop's grass on the page (view/grassmath.js: the numbers): each chunk's blades as one mesh a material, in world
// cells, swaying with the wind's clock. The scene gives the material maker (its level cut and lights as for every other
// full-look texture); this file adds the blade's own: lit as the ground on both faces, the vertex's shade, the sway and
// its tint.
import * as THREE from "three";
import { chunkCells, cellBlades, bladeVerts, swayGlsl, toDisplay, toLinear } from "./grassmath.js";
import { texName } from "./levels.js";

// doc: the grass file (assets-cache.js loadGrass: its JSON, "cells" the records, "base" the site's root)
// make(map, color, alpha cut, tex): the scene's material for a texture of the full look
// thin: 1 the desktop's 9 blades a cell; n: about one in n kept (a lighter device)
export function createGrass(doc, make, { thin = 1 } = {}) {
  const U = { uGTime: { value: 0 }, uGWind: { value: 1 } };
  const glsl = swayGlsl(doc.wave), loader = new THREE.TextureLoader();
  const texs = new Map(), mats = new Map(), stats = { cells: 0, blades: 0, chunks: 0, thin };
  // a texture of the site (nearest, as it is), loaded before its material is made (the level cut reads its size)
  function texture(path) {
    let t = texs.get(path);
    if (!t) {
      t = loader.loadAsync(new URL(path, doc.base).href).then((x) => {
        x.colorSpace = THREE.NoColorSpace;
        x.magFilter = x.minFilter = THREE.NearestFilter;
        x.generateMipmaps = false;
        x.flipY = true;   // (the mesh's v = 0 is the image's bottom)
        x.needsUpdate = true;
        return x;
      });
      texs.set(path, t);
    }
    return t;
  }
  async function material(gi, mi) {
    const k = gi + "." + mi;
    let m = mats.get(k);
    if (m) return m;
    const p = doc.groups[gi].mats[mi], map = await texture(p.tex);
    if ((m = mats.get(k))) return m;
    m = make(map, new THREE.Color(p.color[0], p.color[1], p.color[2]), p.clip, texName(p.tex));
    const own = { uGWave: { value: new THREE.Vector3(...p.wave) }, uGTint: { value: new THREE.Vector4(toLinear(p.tint[0]), toLinear(p.tint[1]), toLinear(p.tint[2]), p.tint[3]) } };
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = (s, r) => {
      if (prev) prev.call(m, s, r);
      Object.assign(s.uniforms, U, own);
      s.vertexShader = glsl.head + s.vertexShader
        .replace("#include <color_vertex>", "#include <color_vertex>" + glsl.color)
        .replace("#include <begin_vertex>", "#include <begin_vertex>" + glsl.move);
      // (both faces lit as the ground under the blade: the desktop's blades carry the ground's own up direction)
      s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  normal = normalize(vNormal);");
    };
    m.customProgramCacheKey = () => `${key ? key.call(m) : ""}|grass`;
    mats.set(k, m);
    return m;
  }
  // one chunk's blades -> a group of meshes (one a material), or null when no grass grows there
  async function build(key) {
    const cells = chunkCells(doc, key);
    if (!cells.length) return null;
    const mesh = doc.mesh, nv = mesh.pos.length / 3, by = new Map();
    let blades = 0;
    for (const c of cells) for (const b of cellBlades(doc, c, thin)) {
      const k = c.group + "." + b.mat;
      let l = by.get(k);
      if (!l) by.set(k, l = { g: c.group, m: b.mat, blades: [] });
      l.blades.push(b);
      blades++;
    }
    const grp = new THREE.Group();
    grp.name = "grass";
    for (const l of by.values()) {
      const n = l.blades.length;
      const pos = new Float32Array(n * nv * 3), nrm = new Float32Array(n * nv * 3), uv = new Float32Array(n * nv * 2);
      const col = new Float32Array(n * nv * 3), top = new Float32Array(n * nv), idx = new Uint32Array(n * mesh.idx.length);
      let o = 0;
      l.blades.forEach((b, bi) => {
        o = bladeVerts(mesh, b, pos, o);
        for (let v = 0; v < nv; v++) {
          const q = bi * nv + v;
          nrm[3 * q + 1] = 1;
          uv[2 * q] = mesh.uv[2 * v]; uv[2 * q + 1] = mesh.uv[2 * v + 1];
          col[3 * q] = col[3 * q + 1] = col[3 * q + 2] = toDisplay(mesh.shade[v]);
          top[q] = mesh.top[v];
        }
        for (let t = 0; t < mesh.idx.length; t++) idx[bi * mesh.idx.length + t] = bi * nv + mesh.idx[t];
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      geo.setAttribute("aGTop", new THREE.BufferAttribute(top, 1));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const m = new THREE.Mesh(geo, await material(l.g, l.m));
      m.name = "grass";
      m.userData.grass = { blades: n };
      m.userData.tex = texName(doc.groups[l.g].mats[l.m].tex);
      grp.add(m);
    }
    grp.userData.grass = { cells: cells.length, blades };
    stats.cells += cells.length; stats.blades += blades; stats.chunks++;
    return grp;
  }
  function drop(grp) { const g = grp && grp.userData.grass; if (g) { stats.cells -= g.cells; stats.blades -= g.blades; stats.chunks--; } }
  // the wind's clock (seconds) and strength, each frame
  function tick(dt, wind = 1) { U.uGTime.value += dt; U.uGWind.value = wind; }
  // the blade textures' names: the full look's meshes of these are the cards the page's own blades replace
  const cardTex = new Set(doc.groups.flatMap((g) => g.mats.map((p) => texName(p.tex))));
  return { build, drop, tick, stats, cardTex, has: (key) => !!(doc.chunks && doc.chunks[key]), uniforms: U };
}
