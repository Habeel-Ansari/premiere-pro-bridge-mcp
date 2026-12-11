const h = require("./ppro.js");
const {
  itemTimes,
  requireUnitSpeed,
  findLinkedPartners,
  splitOne,
} = require("./split.js");
async function edit(p, s, name, a, guard) {
  const { item } = await h.getClip(s, "video", a.track, a.index);
  if ((await h.getClipName(item)) !== a.expectedName)
    throw Error("Clip changed. Read timeline again.");
  const t = await itemTimes(item),
    frame = BigInt(String(await s.getTimebase()));
  const snap = (x) =>
    ((BigInt(Math.round(x * 254016000000)) + frame / 2n) / frame) * frame;
  const at = snap(a.seconds ?? a.duration);
  const refs = [{ item, trackType: "video", trackIndex: a.track }];
  if (name !== "transition_apply")
    refs.push(...(await findLinkedPartners(s, item, "video")));
  if (refs.length > 2) throw Error("Ambiguous audio");
  for (const r of refs) requireUnitSpeed(await itemTimes(r.item), name);
  const check = async () => {
    await guard();
    if (h.sequenceIdOf(await h.getSequence(p)) !== h.sequenceIdOf(s))
      throw Error("Sequence changed");
  };
  const actions = [];
  if (name === "transition_apply") {
    const api = h.ppro;
    if (
      at <= 0n ||
      at > t.end - t.start ||
      !(await api.TransitionFactory.getVideoTransitionMatchNames()).includes(
        a.matchName,
      )
    )
      throw Error("Invalid transition");
    const tr = await api.TransitionFactory.createVideoTransition(a.matchName),
      opt = new api.AddTransitionOptions();
    opt.setApplyToStart(a.edge === "start");
    opt.setDuration(h.tickTime(String(at)));
    opt.setForceSingleSided(true);
    actions.push(() => item.createAddVideoTransitionAction(tr, opt));
  } else if (name === "clip_move") {
    const end = at + t.end - t.start;
    if (at === t.start) throw Error("No change");
    for (const r of refs) {
      const items = await h.getTrackItems(
        await h.getTrack(s, r.trackType, r.trackIndex),
      );
      for (const c of items) {
        const x = await itemTimes(c);
        if (x.start === t.start && x.end === t.end) continue;
        if (at < x.end && end > x.start) throw Error("Destination occupied");
      }
      actions.push(() =>
        r.item.createMoveAction(h.tickTime(String(at - t.start))),
      );
    }
  } else {
    if (at <= t.start || at >= t.end)
      throw Error("Choose a point inside the clip");
    if (name === "clip_split") {
      const ed = await h.getEditor(s);
      await check();
      for (const r of refs) await splitOne(p, s, ed, r, at);
      return { split: true, tracks: refs.length };
    }
    if (name !== "clip_trim") throw Error("Unknown edit");
    for (const r of refs)
      actions.push(() =>
        a.edge === "start"
          ? r.item.createSetStartAction(h.tickTime(String(at)))
          : r.item.createSetEndAction(h.tickTime(String(at))),
      );
  }
  await check();
  await h.runTransaction(p, "Premiere Bridge " + name, (c) => {
    for (const make of actions)
      if (c.addAction(make()) === false) throw Error("Edit declined");
  });
  return { applied: name, tracks: refs.length };
}
module.exports = { edit };
