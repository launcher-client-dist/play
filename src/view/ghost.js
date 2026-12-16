// An invisible player drawn see-through, as the desktop draws it: while its outfit's flags have bit 0 (the Invisible
// spell, an Invisibility Ring, a hidden staff member) every mesh under its actor (the body, the held weapons, the outfit
// pieces, a mount and what it carries) takes one shared see-through material, and each gets its own back when the bit
// clears. Only those who may see an invisible player get its actor at all (today: the hidden staff member, their own),
// so the look keys on the flag, never on whose actor it is. Name plates, bars and speech are sprites: never changed; a
// mesh marked `userData.noGhost` (the ring on the ground) neither.
export const INVISIBLE = 1;
export const isInvisible = (flags) => ((flags | 0) & INVISIBLE) !== 0;

// the desktop's ghost look, approximated: a pale cyan, a little under half opaque, drawn over the ground without
// writing depth (so it never hides the ground or the bodies behind it)
export const GHOST_LOOK = { color: 0x9fe8ff, opacity: 0.4 };
export function makeGhostMaterial(THREE) {
  return new THREE.MeshBasicMaterial({ color: GHOST_LOOK.color, transparent: true, opacity: GHOST_LOOK.opacity, depthWrite: false });
}

// (tests) [the meshes under `root` drawn see-through now, the meshes that may be]
export function ghostShare(root) {
  let n = 0, m = 0;
  root?.traverse((o) => { if (!o.isMesh || o.userData?.noGhost) return; m++; if (o.userData?.ghostOwn) n++; });
  return [n, m];
}
// Every mesh under `root` on `ghost` (on) or back on its own material (off) -> how many changed. Called again while the
// bit stays: a mesh made since (a weapon drawn, a piece dressed, a mount) takes it too.
export function setGhost(root, on, ghost) {
  let n = 0;
  if (!root) return n;
  root.traverse((o) => {
    if (!o.isMesh || o.userData?.noGhost) return;
    o.userData = o.userData || {};
    if (on) {
      if (o.material === ghost) return;
      o.userData.ghostOwn = o.material;
      o.material = ghost;
      n++;
    } else if (o.userData.ghostOwn) {
      o.material = o.userData.ghostOwn;
      delete o.userData.ghostOwn;
      n++;
    }
  });
  return n;
}
