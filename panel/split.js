const {
  getTrackCount,
  getTrack,
  getTrackItems,
  tickTime,
  runTransaction,
} = require("./ppro.js");
function invalidParams(message) {
  const e = new Error(message);
  e.code = "INVALID_PARAMS";
  return e;
}

/** Start/end on the timeline and in/out in the source, as BigInt ticks. */
async function itemTimes(item) {
  return {
    start: BigInt((await item.getStartTime()).ticks),
    end: BigInt((await item.getEndTime()).ticks),
    in: BigInt((await item.getInPoint()).ticks),
    out: BigInt((await item.getOutPoint()).ticks),
  };
}
function requireUnitSpeed(t, what) {
  if (t.out - t.in !== t.end - t.start) {
    throw invalidParams(
      `${what} is not supported on speed-changed clips (source and timeline lengths differ).`,
    );
  }
}

/** Items on the other media type at exactly the same time from the same
 * project item: the video/audio halves Premiere links when a clip is
 * added. The UXP API has no link query, so they are matched by position. */
async function findLinkedPartners(sequence, item, trackType) {
  const otherType = trackType === "audio" ? "video" : "audio";
  const t = await itemTimes(item);
  let pid;
  try {
    pid = await (await item.getProjectItem()).getId();
  } catch {
    return [];
  }
  const partners = [];
  const count = await getTrackCount(sequence, otherType);
  for (let ti = 0; ti < count; ti++) {
    const track = await getTrack(sequence, otherType, ti);
    for (const other of await getTrackItems(track)) {
      try {
        const o = await itemTimes(other);
        if (o.start !== t.start || o.end !== t.end) continue;
        if ((await (await other.getProjectItem()).getId()) !== pid) continue;
        partners.push({ item: other, trackType: otherType, trackIndex: ti });
      } catch {
        /* not a clip with a project item */
      }
    }
  }
  return partners;
}
function slipSteps(item, t, delta) {
  const len = t.out - t.in;
  const maxStep = len / 2n > 0n ? len / 2n : 1n;
  const steps = [];
  let inP = t.in;
  let outP = t.out;
  let remaining = delta;
  while (remaining !== 0n) {
    const mag = remaining < 0n ? -remaining : remaining;
    const step = mag < maxStep ? mag : maxStep;
    const d = remaining < 0n ? -step : step;
    const trimIn = { item, edit: "in", ticks: inP + d };
    const move = { item, edit: "move", ticks: -d };
    const trimOut = { item, edit: "out", ticks: outP + d };
    steps.push(...(d > 0n ? [trimIn, move, trimOut] : [trimOut, move, trimIn]));
    inP += d;
    outP += d;
    remaining -= d;
  }
  return steps;
}

/** Apply timeline edits ({item, edit: start|end|in|out|move, ticks}) one
 * transaction each, in order. Live on 26.5, several time edits in ONE
 * transaction are each validated against the state before the transaction
 * (a move that is only valid after the preceding trim fails with "Invalid
 * parameter", and the earlier edits stay applied), so they can't be
 * batched; the price is one undo step per edit. */
async function runEditsInOrder(project, label, edits) {
  for (const e of edits) {
    await runTransaction(project, `${label} (${e.edit})`, (c) => {
      // Actions must be created inside lockedAccess (required since Premiere 26.3).
      const time = tickTime(String(e.ticks));
      if (e.edit === "start") c.addAction(e.item.createSetStartAction(time));
      else if (e.edit === "end") c.addAction(e.item.createSetEndAction(time));
      else if (e.edit === "in")
        c.addAction(e.item.createSetInPointAction(time));
      else if (e.edit === "out")
        c.addAction(e.item.createSetOutPointAction(time));
      else c.addAction(e.item.createMoveAction(time));
    });
  }
}

/** Find the item on `trackType`/`trackIndex` that starts at `startTicks`
 * and isn't `exclude` (used to pick up a freshly cloned item). */
async function findItemStartingAt(
  sequence,
  trackType,
  trackIndex,
  startTicks,
  exclude,
) {
  const items = await getTrackItems(
    await getTrack(sequence, trackType, trackIndex),
  );
  for (const it of items) {
    if (it === exclude) continue;
    if (BigInt((await it.getStartTime()).ticks) === startTicks) return it;
  }
  return null;
}

/** Razor one track item at `cut`. There is no split action in the UXP API,
 * so: trim the item to one side of the cut, clone it with an overwrite edit
 * into the space that freed (the clone is never longer than that space),
 * then extend and slip the clone so it holds the other side's source. */
async function splitOne(project, sequence, editor, ref, cut) {
  const { item, trackType, trackIndex } = ref;
  const t = await itemTimes(item);
  const left = cut - t.start;
  const right = t.end - cut;
  if (left <= right) {
    await runTransaction(project, "Premiere Bridge clip_split trim", (c) => {
      c.addAction(item.createSetEndAction(tickTime(String(cut))));
    });
    await runTransaction(project, "Premiere Bridge clip_split clone", (c) => {
      c.addAction(
        editor.createCloneTrackItemAction(
          item,
          tickTime(String(left)),
          0,
          0,
          trackType === "video",
          false,
        ),
      );
    });
    const clone = await findItemStartingAt(
      sequence,
      trackType,
      trackIndex,
      cut,
      item,
    );
    if (!clone)
      throw new Error(
        `Cloned the ${trackType} item but could not find the clone at ${cut}.`,
      );
    await runEditsInOrder(project, "Premiere Bridge clip_split fit", [
      { item: clone, edit: "end", ticks: t.end },
      ...slipSteps(clone, { in: t.in, out: t.in + right }, left),
    ]);
  } else {
    await runTransaction(project, "Premiere Bridge clip_split trim", (c) => {
      c.addAction(item.createSetStartAction(tickTime(String(cut))));
    });
    await runTransaction(project, "Premiere Bridge clip_split clone", (c) => {
      c.addAction(
        editor.createCloneTrackItemAction(
          item,
          tickTime(String(-left)),
          0,
          0,
          trackType === "video",
          false,
        ),
      );
    });
    const clone = await findItemStartingAt(
      sequence,
      trackType,
      trackIndex,
      t.start,
      item,
    );
    if (!clone)
      throw new Error(
        `Cloned the ${trackType} item but could not find the clone at ${t.start}.`,
      );
    await runEditsInOrder(project, "Premiere Bridge clip_split fit", [
      ...slipSteps(clone, { in: t.in + left, out: t.out }, -left),
      { item: clone, edit: "end", ticks: cut },
    ]);
  }
}
module.exports = { splitOne, requireUnitSpeed, itemTimes, findLinkedPartners };
