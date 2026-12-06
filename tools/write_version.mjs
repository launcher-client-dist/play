// The build's own folder, at deploy time only (the Pages workflow, after the published files are copied).
//
// Every file of the page is served with a short cache time, and the scripts import each other by relative address, so
// a reload right after a deploy could mix old and new files. This step gives each build its own folder:
//     <site>/b/<build>/style.css, <site>/b/<build>/src/...      (a copy of the site's style.css and src/)
//     <site>/index.html      its stylesheets and its script point into that folder; <meta name="og-build" content="<build>">
//     <site>/version.json    {"build", "clientVersion", "files", "previous"}: what the open page asks (src/net/update.js)
// <build> is the first 12 hex digits of a hash over those files, so the same files give the same folder and any change
// gives a new one: no address of a new build was ever kept by any cache. The site's own style.css and src/ stay where
// they are, for a page opened before this step existed.
//
// --keep-live: the build the live site serves now (its version.json, the site's CNAME) is copied into the new site
// too, so a page still open on it finds a file it had not asked for yet. Best effort: a failure only skips it.
//
// Safe by order: the folder is made and checked first, index.html is written last. On any failure everything this
// step made is removed, index.html is left as it was (the plain page, as before this step), and the exit code is 1.
//     node tools/write_version.mjs _site [--keep-live | --keep-from https://site/]
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CLIENT_VERSION } from "../src/version.js";

const BUILD = /^[0-9a-f]{12}$/;
const IN_BUILD = ["style.css", "src"];   // what a build's folder holds
// index.html's addresses into the build: the stylesheets and the script (already pointing into a build or not)
const REF = /\b(href|src)="(?:b\/[0-9a-f]{12}\/)?(style\.css|src\/[^"]+)"/g;
const META = /[ \t]*<meta name="og-build" content="[0-9a-f]{12}">\r?\n/g;

// index.html with no build in it (what the hash reads, so a second run over its own output gives the same build)
export const plainIndex = (html) => html.replace(META, "").replace(REF, '$1="$2"');
// index.html pointing into a build's folder, with the build's id
export function rewriteIndex(html, build) {
  if (!BUILD.test(build)) throw new Error(`not a build id: ${build}`);
  const plain = plainIndex(html);
  let script = 0, n = 0;
  const out = plain.replace(REF, (_, attr, path) => { n++; if (path === "src/app.js") script++; return `${attr}="b/${build}/${path}"`; });
  if (script !== 1 || n < 2) throw new Error(`index.html: expected the page's script and stylesheets (found ${n} addresses, ${script} script)`);
  const charset = /<meta charset="utf-8">(\r?\n)/.exec(out);
  if (!charset) throw new Error("index.html: no <meta charset> line to put the build id after");
  return out.replace(charset[0], `${charset[0]}<meta name="og-build" content="${build}">${charset[1]}`);
}

// the files of a build, as site-relative addresses with "/", sorted
export function listFiles(site) {
  const out = [];
  const walk = (rel) => {
    const st = statSync(join(site, rel));
    if (st.isDirectory()) { for (const n of readdirSync(join(site, rel)).sort()) walk(`${rel}/${n}`); } else out.push(rel);
  };
  for (const top of IN_BUILD) if (existsSync(join(site, top))) walk(top);
  return out.sort();
}
export function buildId(site, files, indexHtml) {
  const h = createHash("sha256");
  h.update(plainIndex(indexHtml).replace(/\r\n/g, "\n"));
  for (const f of files) { h.update(`\0${f}\0`); h.update(readFileSync(join(site, f))); }
  return h.digest("hex").slice(0, 12);
}
const safePath = (p) => typeof p === "string" && /^[A-Za-z0-9_][A-Za-z0-9_./-]*$/.test(p) && !p.split("/").includes("..") && IN_BUILD.some((t) => p === t || p.startsWith(`${t}/`));

// the live site's current build, copied into <site>/b/<its id>/ (null: nothing kept)
export async function keepPrevious(site, from, build, { fetchImpl = fetch, log = console.log, timeoutMs = 120000 } = {}) {
  let prev = null;
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    const r = await fetchImpl(new URL(`version.json?t=${Date.now()}`, from), { cache: "no-store", signal });
    if (!r.ok) { log(`previous build: the live site has no version.json (${r.status}): nothing to keep`); return null; }
    const v = await r.json();
    if (!BUILD.test(v.build || "") || v.build === build) { log("previous build: none other than this one"); return null; }
    if (!Array.isArray(v.files) || !v.files.length || v.files.length > 5000 || !v.files.every(safePath)) throw new Error("its file list is not usable");
    prev = v.build;
    if (existsSync(join(site, "b", prev))) return prev;   // (already here: a local run in place)
    const tmp = join(site, "b", `.keep-${prev}`);
    rmSync(tmp, { recursive: true, force: true });
    const queue = [...v.files];
    const one = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        const fr = await fetchImpl(new URL(`b/${prev}/${f}`, from), { signal });
        if (!fr.ok) throw new Error(`${f}: ${fr.status}`);
        mkdirSync(dirname(join(tmp, f)), { recursive: true });
        writeFileSync(join(tmp, f), Buffer.from(await fr.arrayBuffer()));
      }
    };
    await Promise.all(Array.from({ length: 8 }, one));
    renameSync(tmp, join(site, "b", prev));
    log(`previous build kept: b/${prev}/ (${v.files.length} files)`);
    return prev;
  } catch (e) {
    log(`previous build not kept: ${e.message}`);
    if (prev) { rmSync(join(site, "b", `.keep-${prev}`), { recursive: true, force: true }); }
    return null;
  }
}

// The step. Returns {build, files, previous}; throws after undoing what it made.
export async function writeBuild(site, { keepFrom = null, log = console.log, fetchImpl = fetch } = {}) {
  site = resolve(site);
  const indexPath = join(site, "index.html");
  const html = readFileSync(indexPath, "utf8");
  const files = listFiles(site);
  if (!files.includes("src/app.js") || !files.includes("style.css")) throw new Error("the site has no src/app.js or style.css");
  const build = buildId(site, files, html);
  const dir = join(site, "b", build), tmp = join(site, "b", `.tmp-${build}`);
  const had = existsSync(dir);
  const undo = () => { rmSync(tmp, { recursive: true, force: true }); if (!had) rmSync(dir, { recursive: true, force: true }); rmSync(join(site, "version.json.tmp"), { force: true }); rmSync(`${indexPath}.tmp`, { force: true }); };
  try {
    const next = rewriteIndex(html, build);
    if (!had) {
      rmSync(tmp, { recursive: true, force: true });
      mkdirSync(tmp, { recursive: true });
      for (const top of IN_BUILD) if (existsSync(join(site, top))) cpSync(join(site, top), join(tmp, top), { recursive: true });
      renameSync(tmp, dir);
    }
    // checked: every file is there, the same size; every address index.html will name exists
    for (const f of files) if (!existsSync(join(dir, f)) || statSync(join(dir, f)).size !== statSync(join(site, f)).size) throw new Error(`b/${build}/${f} is missing or not the same`);
    for (const m of next.matchAll(/\b(?:href|src)="(b\/[0-9a-f]{12}\/[^"]+)"/g)) if (!existsSync(join(site, m[1]))) throw new Error(`index.html names ${m[1]}, which is not there`);
    const previous = keepFrom ? await keepPrevious(site, keepFrom, build, { fetchImpl, log }) : null;
    writeFileSync(join(site, "version.json.tmp"), JSON.stringify({ build, clientVersion: CLIENT_VERSION, previous, files }) + "\n");
    renameSync(join(site, "version.json.tmp"), join(site, "version.json"));
    writeFileSync(`${indexPath}.tmp`, next);
    renameSync(`${indexPath}.tmp`, indexPath);   // (last: the page points into the build only once everything else is in place)
    log(`build ${build}: b/${build}/ (${files.length} files), version.json, index.html`);
    return { build, files, previous };
  } catch (e) {
    undo();
    rmSync(join(site, "version.json"), { force: true });
    throw e;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const site = args.find((a) => !a.startsWith("--")) || "_site";
  let keepFrom = null;
  if (args.includes("--keep-from")) keepFrom = args[args.indexOf("--keep-from") + 1];
  else if (args.includes("--keep-live")) {
    try { const host = readFileSync(join(site, "CNAME"), "utf8").trim(); if (/^[a-z0-9.-]+$/i.test(host)) keepFrom = `https://${host}/`; } catch { /* no CNAME: nothing to keep */ }
  }
  try { await writeBuild(site, { keepFrom }); }
  catch (e) { console.error(`write_version: ${e.message} (nothing written: the plain page stays)`); process.exit(1); }
}
