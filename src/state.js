/**
 * The module's picture of the frame, and pure readers over it.
 *
 * Everything here is a plain function of the state object, so feedbacks,
 * variables and the tests all read the same way. Nothing here talks to the
 * frame.
 *
 * Reply shapes are the ones a real E2 (fw 9.2) gave, which differ from the
 * manual in places: a source's name carries a "-<n>" suffix, a mix layer is
 * two entries (ids 2k and 2k+1) of which one has PgmMode 1 and the other
 * PvwMode 1, and `Layers` on a destination is the count of those entries.
 */

export function emptyState() {
  return {
    connected: false,
    error: "",
    frame: { name: "", version: "", type: "" },
    screens: [], // { id, name, sublayers }
    auxes: [], // { id, name }
    sources: [], // { id, name, type }
    presets: [], // { id, name, sno }
    userKeys: [], // { id, name }
    content: {}, // screen id -> { armed, transTime, layers: [{ id, name, src, pvw, pgm, freeze }] }
    aux: {}, // aux id -> { pvw, pgm }
    recalls: {}, // preset id -> { bus, dests: [key], sigs: { key: sig|null }, at, seq }
    lastRecall: { pvw: null, pgm: null },
  };
}

const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const int = (v, fallback = -1) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
};

/* ------------------------------------------------------------- parsers */

/** "PPT 1-6" for source id 5 is "PPT 1": the frame appends -(id+1). */
export function sourceName(raw, id) {
  const name = String(raw ?? "");
  const suffix = `-${id + 1}`;
  return name.endsWith(suffix) && name.length > suffix.length
    ? name.slice(0, -suffix.length)
    : name;
}

export function parseDestinations(r) {
  return {
    screens: list(r?.ScreenDestination).map((d) => ({
      id: int(d.id),
      name: String(d.Name ?? `Screen ${int(d.id) + 1}`),
      sublayers: Array.isArray(d.Layers) ? d.Layers.length : int(d.Layers, 0),
    })),
    auxes: list(r?.AuxDestination).map((d) => ({
      id: int(d.id),
      name: String(d.Name ?? `Aux ${int(d.id) + 1}`),
    })),
  };
}

export function parseSources(r) {
  return list(r).map((s) => ({
    id: int(s.id),
    name: sourceName(s.Name, int(s.id)),
    type: int(s.SrcType, 0),
  }));
}

export function parsePresets(r) {
  return list(r).map((p) => ({
    id: int(p.id),
    name: String(p.Name ?? ""),
    sno: Number(p.presetSno ?? 0),
  }));
}

export function parseUserKeys(r) {
  return list(r?.UserKey ?? r).map((k) => ({
    id: int(k.id),
    name: String(k.Name ?? `User key ${int(k.id) + 1}`),
  }));
}

export function parseContent(r) {
  const t = list(r?.Transition)[0];
  return {
    /* null = the frame did not say; a feedback must not light on that. */
    armed: t && t.ArmMode != null ? int(t.ArmMode, 0) > 0 : null,
    transTime: t ? int(t.TransTime, 0) : null,
    layers: list(r?.Layers).map((l) => ({
      id: int(l.id),
      name: String(l.Name ?? ""),
      src: int(l.LastSrcIdx),
      pvw: int(l.PvwMode, 0),
      pgm: int(l.PgmMode, 0),
      freeze: int(l.Freeze, 0),
    })),
  };
}

export function parseAuxContent(r) {
  return { pvw: int(r?.PvwLastSrcIndex), pgm: int(r?.PgmLastSrcIndex) };
}

export function parseFrame(r) {
  const sys = r?.System ?? r ?? {};
  const f = list(sys.FrameCollection?.Frame)[0] ?? {};
  return {
    name: String(f.Name ?? sys.Name ?? ""),
    version: String(f.Version ?? sys.Version ?? ""),
    type: String(f.FrameTypeName ?? sys.FrameTypeName ?? ""),
  };
}

/* ------------------------------------------------------------- layers */

/** How many mix layers a screen has: its entries come in A/B pairs. */
export const mixCount = (screen) => Math.ceil((screen?.sublayers || 0) / 2);

/** The mix layer (1-based) an entry belongs to. */
export const mixOf = (layerId) => Math.floor(layerId / 2) + 1;

/**
 * A layer option is "m<n>" (mix layer n, the module picks the A or B side)
 * or "s<id>" (that exact entry). Anything else is not a layer.
 */
export function parseLayer(sel) {
  const m = /^([ms])(\d+)$/.exec(String(sel ?? "").trim());
  if (!m) return null;
  const n = Number(m[2]);
  if (m[1] === "m" && n < 1) return null;
  return { kind: m[1], n };
}

/**
 * Which entry of a screen to write to, for a layer option and a bus.
 *
 *   preview: the side of the pair that is NOT on program. The frame flips the
 *            sides at every transition, so this cannot be a fixed id.
 *   program: the side that IS on program (a hot change, live at once).
 *
 * Returns `{ id }`, or `{ error }` when the answer is not known. It never
 * falls back to a guess: writing to the wrong side of a pair changes what is
 * on program.
 */
export function pickLayer(content, sel, bus) {
  const layer = parseLayer(sel);
  if (!layer) return { error: `"${sel}" is not a layer` };
  if (layer.kind === "s") return { id: layer.n };
  if (!content) return { error: "the screen's layers have not been read yet" };
  const ids = [2 * (layer.n - 1), 2 * (layer.n - 1) + 1];
  const pair = content.layers.filter((l) => ids.includes(l.id));
  if (!pair.length) return { error: `the screen has no layer ${layer.n}` };
  if (bus === "pgm") {
    const live = pair.find((l) => l.pgm > 0);
    return live
      ? { id: live.id }
      : { error: `layer ${layer.n} is not on program` };
  }
  const off = pair.filter((l) => !(l.pgm > 0));
  const side = off.find((l) => l.pvw > 0) ?? off[0];
  return side
    ? { id: side.id }
    : { error: `both sides of layer ${layer.n} are on program` };
}

/* --------------------------------------------------------------- tally */

const onBus = (l, bus) => (bus === "pgm" ? l.pgm > 0 : l.pvw > 0);

/** The source on a mix layer of a screen, on one bus; -1 when none or unknown. */
export function layerSource(state, screenId, mix, bus) {
  const c = state.content[screenId];
  if (!c) return -1;
  const l = c.layers.find((x) => mixOf(x.id) === mix && onBus(x, bus));
  return l ? l.src : -1;
}

/**
 * Is this source showing? `screens` empty means any screen; `layer` is
 * "any" or a layer option; `bus` is "pvw", "pgm" or "either".
 */
export function sourceOn(state, { source, screens, layer, bus }) {
  const src = int(source);
  if (src < 0) return false;
  const want = list(screens).map((s) => int(s));
  const sel = layer && layer !== "any" ? parseLayer(layer) : null;
  if (layer && layer !== "any" && !sel) return false;
  const buses =
    bus === "either" ? ["pvw", "pgm"] : [bus === "pgm" ? "pgm" : "pvw"];
  for (const screen of state.screens) {
    if (want.length && !want.includes(screen.id)) continue;
    const c = state.content[screen.id];
    if (!c) continue;
    for (const l of c.layers) {
      if (l.src !== src) continue;
      if (sel?.kind === "m" && mixOf(l.id) !== sel.n) continue;
      if (sel?.kind === "s" && l.id !== sel.n) continue;
      if (buses.some((b) => onBus(l, b))) return true;
    }
  }
  return false;
}

export function auxSourceOn(state, { aux, source, bus }) {
  const a = state.aux[int(aux)];
  const src = int(source);
  if (!a || src < 0) return false;
  if (bus === "either") return a.pvw === src || a.pgm === src;
  return (bus === "pgm" ? a.pgm : a.pvw) === src;
}

/** null = not known. */
export function screenArmed(state, screenId) {
  return state.content[int(screenId)]?.armed ?? null;
}

/* ------------------------------------------------------------- presets */

export const screenKey = (id) => `s${id}`;
export const auxKey = (id) => `a${id}`;

/**
 * What a destination is showing on a bus, boiled down to "which source on
 * which mix layer". Null when the destination has not been read.
 *
 * The frame cannot be asked which preset is on a screen, so a preset key is
 * lit by comparison: the module remembers this signature just after it
 * recalled the preset, and the key stays lit on a bus for as long as that bus
 * still shows it. Whoever does the transition, the key follows the picture.
 */
export function signature(state, key, bus) {
  const id = Number(key.slice(1));
  if (key[0] === "a") {
    const a = state.aux[id];
    return a ? String(bus === "pgm" ? a.pgm : a.pvw) : null;
  }
  const c = state.content[id];
  if (!c) return null;
  return c.layers
    .filter((l) => onBus(l, bus) && l.src >= 0)
    .map((l) => `${mixOf(l.id)}:${l.src}`)
    .sort()
    .join(",");
}

function recallMatches(state, r, key, bus) {
  const sig = r.sigs[key];
  /* Just recalled, picture not read back yet: true on the bus it went to. */
  if (sig == null) return r.bus === bus;
  return signature(state, key, bus) === sig;
}

/**
 * Is this preset what its destinations show on this bus? Only presets
 * recalled through this connection can be: the module has never seen the
 * picture any other preset makes.
 */
export function presetOn(state, presetId, bus) {
  const id = int(presetId);
  const r = state.recalls[id];
  if (!r || !r.dests.length) return false;
  const b = bus === "pgm" ? "pgm" : "pvw";
  return r.dests.every((key) => {
    if (!recallMatches(state, r, key, b)) return false;
    /* Two presets with the same sources: the later recall is the one on show. */
    for (const [otherId, other] of Object.entries(state.recalls)) {
      if (Number(otherId) === id || other.seq < r.seq) continue;
      if (other.dests.includes(key) && recallMatches(state, other, key, b))
        return false;
    }
    return true;
  });
}

/* --------------------------------------------------------------- names */

export const sourceLabel = (state, id) =>
  id < 0
    ? ""
    : (state.sources.find((s) => s.id === id)?.name ?? `Source ${id}`);
export const presetLabel = (state, id) =>
  id == null
    ? ""
    : (state.presets.find((p) => p.id === id)?.name ?? `Preset ${id}`);
