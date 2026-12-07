import { EventEmitter } from "node:events";

import { Rpc } from "./rpc.js";
import * as read from "./state.js";

/**
 * The link to one frame: a poll that keeps `state` current, and the commands
 * the actions call.
 *
 * Two rates. What the show is made of (destinations, sources, presets, user
 * keys) is read every few seconds. What is on the screens (listContent per
 * screen, listAuxContent per aux) is read every poll interval, and again
 * straight after any command, so a key changes colour without waiting a
 * full interval.
 *
 * A command throws an Error with a sentence in it; the action logs it.
 */

const STRUCTURE_MS = 5000;
/** How long after a recall the picture is trusted to be the preset's. */
const LOOK_SETTLE_MS = 300;
/** Upper bound for one frame of a transition, for "put the arming back". */
const FRAME_MS = 40;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = (v) =>
  (Array.isArray(v) ? v : v == null || v === "" ? [] : [v])
    .map((x) => Number.parseInt(x, 10))
    .filter((n) => Number.isFinite(n) && n >= 0);
const refs = (list) => list.map((id) => ({ id }));

export class Frame extends EventEmitter {
  /**
   * @param {() => {host?: string, port?: number, interval?: number, auth?: object}} config
   * @param {(level: string, text: string) => void} log
   */
  constructor(config, log) {
    super();
    this.config = config;
    this.log = log;
    this.rpc = new Rpc(config);
    this.state = read.emptyState();
    this.run = 0;
    this.timer = null;
    this.polling = false;
    this.again = false;
    this.structureAt = 0;
    this.readAt = {};
    this.presetDests = new Map();
    this.seq = 0;
    this.takes = Promise.resolve();
    this.snapshot = "";
    this.said = new Set();
    this.userKeyPlain = false;
  }

  /* ---------------------------------------------------------------- poll */

  start() {
    this.stop();
    this.state = read.emptyState();
    this.structureAt = 0;
    this.readAt = {};
    this.presetDests.clear();
    this.said.clear();
    this.polling = false;
    this.snapshot = "";
    this.run++;
    this.tick(this.run);
  }

  stop() {
    this.run++;
    clearTimeout(this.timer);
    this.timer = null;
    this.rpc.clear();
  }

  /** Read the screens again now (a command has just changed them). */
  kick() {
    if (this.polling) {
      this.again = true;
      return;
    }
    clearTimeout(this.timer);
    this.tick(this.run);
  }

  async tick(run) {
    if (run !== this.run) return;
    this.polling = true;
    this.again = false;
    const s = this.state;
    try {
      if (Date.now() - this.structureAt >= STRUCTURE_MS) {
        await this.readStructure();
        this.structureAt = Date.now();
      }
      await this.readContent();
      s.connected = true;
      s.error = "";
    } catch (e) {
      if (run !== this.run) return;
      s.connected = false;
      s.error = e.message;
      this.structureAt = 0;
    }
    this.polling = false;
    if (run !== this.run) return;
    const snapshot = JSON.stringify(s);
    if (snapshot !== this.snapshot) {
      this.snapshot = snapshot;
      this.emit("change");
    }
    const wait = this.again
      ? 0
      : Math.max(100, Number(this.config().interval) || 500);
    this.timer = setTimeout(() => this.tick(run), wait);
  }

  /** A read the show can live without: say once why it is missing. */
  async optional(method, params, fallback) {
    try {
      return await this.rpc.read(method, params);
    } catch (e) {
      if (!this.said.has(method)) {
        this.said.add(method);
        this.log("warn", `${e.message}. Carrying on without it.`);
      }
      return fallback;
    }
  }

  async readStructure() {
    const s = this.state;
    const dests = read.parseDestinations(
      await this.rpc.read("listDestinations", { type: 0 }),
    );
    s.screens = dests.screens;
    s.auxes = dests.auxes;
    s.sources = read.parseSources(
      await this.rpc.read("listSources", { type: 0 }),
    );
    const presets = read.parsePresets(
      await this.rpc.read("listPresets", { ScreenDest: -1, AuxDest: -1 }),
    );
    if (JSON.stringify(presets) !== JSON.stringify(s.presets)) {
      /* Presets were saved, renamed or deleted: what each one covers may have moved. */
      this.presetDests.clear();
      for (const id of Object.keys(s.recalls))
        if (!presets.some((p) => p.id === Number(id))) delete s.recalls[id];
    }
    s.presets = presets;
    s.userKeys = read.parseUserKeys(
      await this.optional("listUserKeys", {}, []),
    );
    if (!s.frame.version)
      s.frame = read.parseFrame(
        await this.optional("getFrameSettings", {}, {}),
      );
    for (const id of Object.keys(s.content))
      if (!s.screens.some((x) => x.id === Number(id))) delete s.content[id];
    for (const id of Object.keys(s.aux))
      if (!s.auxes.some((x) => x.id === Number(id))) delete s.aux[id];
  }

  async readContent() {
    const s = this.state;
    for (const screen of s.screens) {
      s.content[screen.id] = read.parseContent(
        await this.rpc.read("listContent", { id: screen.id }),
      );
      this.readAt[read.screenKey(screen.id)] = Date.now();
    }
    for (const aux of s.auxes) {
      s.aux[aux.id] = read.parseAuxContent(
        await this.rpc.read("listAuxContent", { id: aux.id }),
      );
      this.readAt[read.auxKey(aux.id)] = Date.now();
    }
    /* Remember the picture each fresh recall made, once it has had time to land. */
    for (const r of Object.values(s.recalls))
      for (const key of r.dests)
        if (
          r.sigs[key] == null &&
          (this.readAt[key] || 0) - r.at >= LOOK_SETTLE_MS
        )
          r.sigs[key] = read.signature(s, key, r.bus);
  }

  /* ------------------------------------------------------------ commands */

  /**
   * Read one screen now, ahead of the poll. Anything that depends on which
   * side of a layer is on program, or on what is armed, asks first: the
   * polled copy can be a few hundred ms old, and a key that transitions and
   * then changes preview would otherwise write to the side that just went
   * live.
   */
  async fresh(id) {
    const c = read.parseContent(await this.rpc.command("listContent", { id }));
    this.state.content[id] = c;
    this.readAt[read.screenKey(id)] = Date.now();
    return c;
  }

  need() {
    if (!this.state.connected)
      throw new Error(
        `not connected to the frame${this.state.error ? ` (${this.state.error})` : ""}`,
      );
  }

  /** Recall a preset to preview ("pvw") or straight to program ("pgm"). */
  async recallPreset(presetId, bus) {
    const id = Number.parseInt(presetId, 10);
    if (!Number.isFinite(id) || id < 0) throw new Error("no preset chosen");
    const b = bus === "pgm" ? "pgm" : "pvw";
    await this.rpc.command("activatePreset", { id, type: b === "pgm" ? 1 : 0 });
    let dests = this.presetDests.get(id);
    if (!dests) {
      try {
        const r = await this.rpc.command("listDestinationsForPreset", { id });
        dests = [
          ...ids((r?.ScreenDest || []).map((d) => d.id)).map(read.screenKey),
          ...ids((r?.AuxDest || []).map((d) => d.id)).map(read.auxKey),
        ];
        this.presetDests.set(id, dests);
      } catch (e) {
        dests = [];
        this.log("warn", `${e.message}. The preset key will not light.`);
      }
    }
    const s = this.state;
    s.recalls[id] = {
      bus: b,
      dests,
      sigs: Object.fromEntries(dests.map((k) => [k, null])),
      at: Date.now(),
      seq: ++this.seq,
    };
    s.lastRecall[b] = id;
    this.snapshot = "";
    this.kick();
  }

  armCall(arm, screens, auxes) {
    return this.rpc.command("armUnarmDestination", {
      arm: arm ? 1 : 0,
      ScreenDestination: refs(screens),
      AuxDestination: refs(auxes),
    });
  }

  /** Arm, unarm, toggle, or solo (arm these and unarm every other). */
  async arm({ screens, auxes, mode }) {
    const S = ids(screens);
    const A = ids(auxes);
    if (!S.length && !A.length) throw new Error("no destination chosen");
    const s = this.state;
    if (mode === "toggle") {
      if (A.length)
        throw new Error(
          "the frame does not report whether an aux is armed, so it cannot be toggled",
        );
      const on = [];
      const off = [];
      for (const id of S) {
        const armed = (await this.fresh(id)).armed;
        if (armed == null)
          throw new Error(`whether screen ${id} is armed is not known yet`);
        (armed ? off : on).push(id);
      }
      if (on.length) await this.armCall(1, on, []);
      if (off.length) await this.armCall(0, off, []);
    } else if (mode === "solo") {
      await this.armCall(1, S, A);
      const otherS = s.screens.map((x) => x.id).filter((id) => !S.includes(id));
      const otherA = s.auxes.map((x) => x.id).filter((id) => !A.includes(id));
      if (otherS.length || otherA.length) await this.armCall(0, otherS, otherA);
    } else {
      await this.armCall(mode !== "unarm", S, A);
    }
    this.kick();
  }

  /** Cut or transition whatever is armed. */
  async takeArmed(mode) {
    await this.rpc.command(mode === "cut" ? "cut" : "allTrans", {});
    this.kick();
  }

  /**
   * Cut or transition the chosen destinations and no others.
   *
   * The frame only has "transition everything armed", so this arms the
   * chosen ones, unarms the rest, waits `settle` ms and fires. Takes queue
   * behind one another: two keys pressed together must not interleave their
   * arming. `restore` puts the screens' arming back afterwards (auxes are
   * left as set, because the frame does not report theirs).
   */
  take(options) {
    const job = this.takes.then(() => this.takeNow(options));
    this.takes = job.catch(() => {});
    return job;
  }

  async takeNow({ screens, auxes, mode, settle, restore }) {
    const S = ids(screens);
    const A = ids(auxes);
    if (!S.length && !A.length) throw new Error("no destination chosen");
    const s = this.state;
    this.need();
    const before = {};
    if (restore)
      for (const x of s.screens) before[x.id] = (await this.fresh(x.id)).armed;
    const otherS = s.screens.map((x) => x.id).filter((id) => !S.includes(id));
    const otherA = s.auxes.map((x) => x.id).filter((id) => !A.includes(id));
    const wait = Math.min(2000, Math.max(0, Number(settle) || 0));
    await this.armCall(1, S, A);
    if (otherS.length || otherA.length) await this.armCall(0, otherS, otherA);
    if (wait) await sleep(wait);
    const cut = mode === "cut";
    await this.rpc.command(cut ? "cut" : "allTrans", {});
    this.kick();
    if (!restore) return;
    const frames = cut
      ? 0
      : Math.max(0, ...S.map((id) => s.content[id]?.transTime || 0));
    await sleep(frames * FRAME_MS + Math.max(wait, 200));
    const rearm = otherS.filter((id) => before[id] === true);
    const unarm = S.filter((id) => before[id] === false);
    if (rearm.length) await this.armCall(1, rearm, []);
    if (unarm.length) await this.armCall(0, unarm, []);
    this.kick();
  }

  /**
   * Run `one(screenId)` for each screen; a failure on one does not stop the
   * others, and every failure is reported together.
   */
  async eachScreen(screens, one) {
    const S = ids(screens);
    if (!S.length) throw new Error("no screen chosen");
    this.need();
    const failed = [];
    for (const id of S) {
      const name =
        this.state.screens.find((x) => x.id === id)?.name ?? `screen ${id}`;
      try {
        await one(id);
      } catch (e) {
        failed.push(`${name}: ${e.message}`);
      }
    }
    this.kick();
    if (failed.length) throw new Error(failed.join("; "));
  }

  /** Put a source on a layer, in preview or (hot) on program. */
  routeLayer({ screens, layer, source, bus }) {
    const src = Number.parseInt(source, 10);
    if (!Number.isFinite(src) || src < 0) throw new Error("no source chosen");
    const b = bus === "pgm" ? "pgm" : "pvw";
    return this.eachScreen(screens, async (id) => {
      const pick = read.pickLayer(await this.fresh(id), layer, b);
      if (pick.error) throw new Error(pick.error);
      const change = { id: pick.id, LastSrcIdx: src };
      if (b === "pvw") change.PvwMode = 1;
      await this.rpc.command("changeContent", { id, Layers: [change] });
    });
  }

  async routeAux({ auxes, source, bus }) {
    const A = ids(auxes);
    const src = Number.parseInt(source, 10);
    if (!A.length) throw new Error("no aux chosen");
    if (!Number.isFinite(src) || src < 0) throw new Error("no source chosen");
    const field = bus === "pgm" ? "PgmLastSrcIndex" : "PvwLastSrcIndex";
    for (const id of A)
      await this.rpc.command("changeAuxContent", { id, [field]: src });
    this.kick();
  }

  /** Apply a user key to a layer, on its preview or program side. */
  applyUserKey({ key, screens, layer, bus }) {
    const k = Number.parseInt(key, 10);
    if (!Number.isFinite(k) || k < 0) throw new Error("no user key chosen");
    const b = bus === "pgm" ? "pgm" : "pvw";
    return this.eachScreen(screens, async (id) => {
      const pick = read.pickLayer(await this.fresh(id), layer, b);
      if (pick.error) throw new Error(pick.error);
      await this.recallUserKey(k, id, pick.id);
    });
  }

  /**
   * The manual gives ScreenDestination and Layer as lists of {id}. That has
   * not been run against a frame, so if it is refused the plain-number form
   * is tried once and remembered.
   */
  async recallUserKey(key, screen, layer) {
    const plain = { id: key, ScreenDestination: [screen], Layer: [layer] };
    const objects = {
      id: key,
      ScreenDestination: refs([screen]),
      Layer: refs([layer]),
    };
    if (this.userKeyPlain) return this.rpc.command("recallUserKey", plain);
    try {
      return await this.rpc.command("recallUserKey", objects);
    } catch (e) {
      if (!/refused|Invalid|param/i.test(e.message)) throw e;
      await this.rpc.command("recallUserKey", plain);
      this.userKeyPlain = true;
      this.log(
        "info",
        "This frame takes recallUserKey with plain numbers; using that from now on.",
      );
    }
  }
}
