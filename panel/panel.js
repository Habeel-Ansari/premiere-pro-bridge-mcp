const h = require("./ppro.js"),
  { valid } = require("./policy.js");
const fs = require("uxp").storage.localFileSystem;
const state = (t) => (document.getElementById("state").textContent = t);
let pinnedName = "";
let target = "",
  until = 0,
  since = 0,
  busy = false;
async function project() {
  const p = await h.getActiveProject();
  if (String(p.path) !== target || Date.now() >= until) {
    lock();
    throw Error("Locked or wrong project");
  }
  return p;
}
function lock() {
  until = 0;
  state("Locked");
}
document.getElementById("stop").addEventListener("click", lock);
document.getElementById("arm").addEventListener("click", async () => {
  try {
    const p = await h.getActiveProject();
    if (!p.path || !p.name) throw Error("Save project first");
    target = String(p.path);
    pinnedName = p.name;
    since = Date.now();
    until = since + 600000;
    state("Enabled: " + p.name);
  } catch (e) {
    lock();
    state("Locked: " + String(e.message).slice(0, 100));
  }
});
state("Ready - locked");
async function handle(name, a) {
  if (!valid(name, a)) throw Error("Invalid request");
  const p = await project();
  if (name === "project_info")
    return {
      name: p.name,
      sequences: (await p.getSequences()).map((s) => s.name),
    };
  if (name === "sequence_create") {
    const seq = await p.createSequence(a.name);
    return { created: seq.name };
  }
  if (name === "project_items") {
    const out = [];
    async function walk(b) {
      for (const c of await h.getBinChildren(b)) {
        if (out.length >= 500) break;
        if (h.isBinItem(c)) await walk(c);
        else out.push({ id: String(await c.getId()), name: c.name });
      }
    }
    await walk(await p.getRootItem());
    return out;
  }
  const s = await h.getSequence(p);
  if (name === "timeline") {
    const clips = [];
    for (let t = 0; t < (await s.getVideoTrackCount()); t++)
      for (const c of await h.getTrackItems(await s.getVideoTrack(t))) {
        if (clips.length < 500)
          clips.push({
            track: t,
            index: clips.filter((x) => x.track === t).length,
            name: await h.getClipName(c),
            start: (await c.getStartTime()).seconds,
            end: (await c.getEndTime()).seconds,
          });
      }
    const markers = await (await h.ppro.Markers.getMarkers(s)).getMarkers();
    const labels = [];
    for (const m of markers) labels.push(await m.getName());
    return { sequence: s.name, clips, labels };
  }
  if (name === "transition_list")
    return h.ppro.TransitionFactory.getVideoTransitionMatchNames();
  if (
    (name.startsWith("clip_") && name !== "clip_insert") ||
    name === "transition_apply"
  )
    return require("./edit.js").edit(p, s, name, a, project);
  const at = h.ppro.TickTime.createWithSeconds(a.seconds);
  let action;
  if (name === "marker_add") {
    const m = await h.ppro.Markers.getMarkers(s);
    action = () =>
      m.createAddMarkerAction(
        a.name,
        "Comment",
        at,
        h.ppro.TickTime.TIME_ZERO,
        "",
      );
  } else if (name === "clip_insert") {
    const item = await h.findProjectItemById(p, a.itemId);
    const ed = await h.getEditor(s);
    action = () => ed.createInsertProjectItemAction(item, at, 0, 0, false);
  }
  await project();
  if (h.sequenceIdOf(await h.getSequence(p)) !== h.sequenceIdOf(s))
    throw Error("Sequence changed");
  await h.runTransaction(p, "Premiere Bridge " + name, (c) => {
    if (!action || c.addAction(action()) === false) throw Error("Denied");
  });
  return { applied: name };
}
async function poll() {
  if (busy || !until) return;
  if (Date.now() >= until) return lock();
  busy = true;
  try {
    const folder = await fs.getDataFolder();
    for (const f of await folder.getEntries()) {
      if (!/^q-[a-f0-9]{32}\.json$/.test(f.name)) continue;
      if (!f.isFile || (await f.getMetadata()).size > 2048) continue;
      const raw = await f.read();
      if (raw.length > 2048) continue;
      let q;
      try {
        q = JSON.parse(raw);
      } catch (e) {
        continue;
      }
      if (
        !until ||
        !q ||
        !Number.isSafeInteger(q.time) ||
        q.time < since ||
        q.time > Date.now() ||
        Date.now() - q.time > 12000
      )
        continue;
      await f.delete();
      let result;
      try {
        result = { data: await handle(q.name, q.args) };
        state(pinnedName + " / " + q.name);
      } catch (e) {
        result = { error: "Operation rejected or Premiere API unavailable" };
        state("Rejected: " + String(e.message).slice(0, 85));
      }
      const file = await folder.createFile("r-" + f.name.slice(2), {
        overwrite: false,
      });
      await file.write(JSON.stringify(result));
    }
  } catch (e) {
    state("Storage " + String(e.message).slice(0, 75));
  } finally {
    busy = false;
  }
}
setInterval(poll, 450);
