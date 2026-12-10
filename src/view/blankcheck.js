// A world that draws nothing after the entry: the bars, the minimap and the name plates show, the world itself stays at
// the canvas's clear colour. Seen when the graphics card refuses the world's shaders (the ground, the props and the
// bodies all go through them; the name plates do not), when the WebGL context is lost and not given back, and when
// nothing of the world comes in. Pure: the view's health each check in, a finding out (once until rearmed), or null.
//
// health: { chunks, actors (the chunk and body meshes the view holds), lost (the context lost now),
//           failed: [{ world, type, line }] (the programs the card refused: a world material's or another's, its
//           material type and the first line of its log),
//           drawn: true | false | null (the last sampled picture more than the clear colour; null: not sampled) }
// A finding: { kind, why } (why: one line). kind "shader" (a world shader refused) and "blank" (the meshes are there but
// the picture stays the clear colour) may be cured by the plain path (view's plainWorld: no torch light, no shadows);
// "lost" and "load" are not.
export const BLANK_ERROR_MS = 3000;    // a world shader refused: told this long after the entry
export const BLANK_DRAWN_MS = 6000;    // a flat picture with the meshes there: told from this long after the entry...
export const BLANK_FLAT_CHECKS = 3;    // ...after this many flat samples in a row
export const BLANK_LOST_MS = 5000;     // a lost context not given back in this long
export const BLANK_LOAD_MS = 30000;    // no chunk and no body this long after the entry (a slow phone network is not this)
export const ROWS_SAMPLED = 9;         // the picture's rows read for a sample
export const FLAT_SHARE = 0.97;        // a picture this much the clear colour is flat (the name plates and flames are small)

export class BlankCheck {
  constructor(enteredAt) {
    this.enteredAt = enteredAt;
    this.lostAt = null;
    this.flat = 0;
    this.told = false;
  }

  // after the plain path was put on: checked again from now, a refused shader told after a shorter grace (the world's
  // programs are built again at the next frame)
  rearm(now) {
    this.enteredAt = now - BLANK_ERROR_MS + 1500;
    this.flat = 0;
    this.told = false;
  }

  // now (ms, the clock enteredAt came from) and the view's health -> the first finding, else null
  check(now, h) {
    if (this.told || !h) return null;
    if (!h.lost) this.lostAt = null;
    else if (this.lostAt == null) this.lostAt = now;
    const since = now - this.enteredAt, held = (h.chunks || 0) + (h.actors || 0);
    if (h.drawn === false && held > 0) this.flat++;
    else if (h.drawn === true) this.flat = 0;
    let found = null;
    const bad = (h.failed || []).find((f) => f.world);
    if (this.lostAt != null && now - this.lostAt >= BLANK_LOST_MS) found = { kind: "lost", why: "the WebGL context was lost and not given back" };
    else if (h.lost) found = null;
    else if (bad && since >= BLANK_ERROR_MS) found = { kind: "shader", why: `the graphics card refused a world shader (${bad.type || "?"}: ${bad.line || "no log"})` };
    else if (this.flat >= BLANK_FLAT_CHECKS && since >= BLANK_DRAWN_MS) found = { kind: "blank", why: `${h.chunks || 0} chunks and ${h.actors || 0} bodies held but the picture is only the clear colour` };
    else if (!held && since >= BLANK_LOAD_MS) found = { kind: "load", why: `nothing of the world came in after ${Math.round(since / 1000)} s (no chunk, no body)` };
    if (!found) return null;
    this.told = true;
    return found;
  }
}

// a world material's program, by the keys scene.js gives its materials: the levels' shading of the ground and the props
// ("lv-tex", "lv-px"), the torches' light on everything of the world ("|torch", "|plain" without it), the bodies' tint
// ("actor-tint")
export const WORLD_PROGRAM = /\|torch|\|plain|lv-tex|lv-px|actor-tint/;

// the first line of a refused program's logs (three's diagnostics): the fragment shader's, the vertex shader's, the link's
export function firstLogLine(d) {
  for (const log of [d?.fragmentShader?.log, d?.vertexShader?.log, d?.programLog]) {
    const line = String(log || "").split("\n").map((l) => l.replace(/\0/g, "").trim()).find(Boolean);
    if (line) return line.slice(0, 160);
  }
  return "";
}

// what the page does with a finding: the plain path first, when the finding may be cured by it and it is not on yet;
// else the banner. -> "plain" | "banner"
export function blankAction(found, plainOn) {
  return (found.kind === "shader" || found.kind === "blank") && !plainOn ? "plain" : "banner";
}
