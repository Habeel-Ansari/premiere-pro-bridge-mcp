const clip = { track: "integer", index: "integer", expectedName: "string" };
const timed = { ...clip, seconds: "number" };
const tools = {
  project_info: {},
  project_items: {},
  timeline: {},
  sequence_create: { name: "string" },
  marker_add: { name: "string", seconds: "number" },
  clip_insert: { itemId: "string", seconds: "number" },
  clip_trim: { ...timed, edge: "string" },
  clip_move: timed,
  clip_split: timed,
  transition_list: {},
  transition_apply: {
    ...clip,
    edge: "string",
    duration: "number",
    matchName: "string",
  },
};
function valid(name, args) {
  if (
    typeof name !== "string" ||
    !Object.prototype.hasOwnProperty.call(tools, name) ||
    !args ||
    typeof args !== "object" ||
    Array.isArray(args)
  )
    return false;
  const spec = tools[name];
  return (
    Object.keys(spec).length === Object.keys(args).length &&
    Object.keys(spec).every((k) => {
      if (!Object.prototype.hasOwnProperty.call(args, k)) return false;
      const v = args[k];
      if (spec[k] === "integer")
        return Number.isSafeInteger(v) && v >= 0 && v < 10000;
      if (spec[k] === "number")
        return (
          Number.isFinite(v) &&
          (k === "duration" ? v > 0 && v <= 10 : v >= 0 && v <= 86400)
        );
      if (
        typeof v !== "string" ||
        !v.trim() ||
        v.length > 160 ||
        /[\x00-\x1f\x7f]/.test(v)
      )
        return false;
      if (k === "edge") return ["start", "end"].includes(v);
      if (k === "itemId") return /^[a-z0-9_-]{1,80}$/i.test(v);
      return k !== "name" || /^[\p{L}\p{N} .,_-]{1,80}$/u.test(v);
    })
  );
}
module.exports = { tools, valid };
