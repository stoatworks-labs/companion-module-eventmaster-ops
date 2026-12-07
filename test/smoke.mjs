/**
 * Smoke test: the pure readers, then the whole module against the mock
 * frame in test/mock-frame.mjs. No real frame is involved, so a pass means
 * the module agrees with itself and with the reply shapes a real E2 gave.
 * It does not mean a frame accepts the commands. See docs/NOTES.md.
 */

import assert from "node:assert/strict";

import ModuleInstance from "../src/main.js";
import { Frame } from "../src/frame.js";
import * as read from "../src/state.js";
import { createMockFrame, defaultShow } from "./mock-frame.mjs";

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`FAIL  ${name}\n      ${e.message}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, cond, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (cond()) return;
    await sleep(20);
  }
  assert.fail(`timed out waiting for: ${what}`);
}

/** A stand-in for Companion that records what the module registered. */
function harness(port, config = {}) {
  const recorded = { values: {}, log: [] };
  const self = Object.create(ModuleInstance.prototype);
  Object.defineProperty(self, "label", {
    value: "em-front",
    configurable: true,
  });
  self.config = { host: "127.0.0.1", port, interval: 100, ...config };
  self.setActionDefinitions = (v) => (recorded.actions = v);
  self.setFeedbackDefinitions = (v) => (recorded.feedbacks = v);
  self.setVariableDefinitions = (v) => {
    if (Array.isArray(v))
      throw new Error("Variable definitions should be an object, not an array");
    recorded.variableDefs = v;
  };
  self.setVariableValues = (v) =>
    (recorded.values = { ...recorded.values, ...v });
  self.setPresetDefinitions = (structure, presets) => {
    assert.ok(
      Array.isArray(structure),
      "preset structure must be the FIRST argument and an array",
    );
    assert.ok(
      presets && !Array.isArray(presets),
      "preset definitions must be the second argument, an object",
    );
    recorded.structure = structure;
    recorded.presets = presets;
  };
  self.updateStatus = (status, message) =>
    (recorded.status = [status, message]);
  self.log = (level, text) => recorded.log.push([level, text]);
  self.checkAllFeedbacks = () => (recorded.checkedAll = true);
  self.checkFeedbacks = () => {
    throw new Error(
      "bare checkFeedbacks() checks nothing: use checkAllFeedbacks()",
    );
  };
  self.frame = new Frame(
    () => ({
      host: self.config.host,
      port: self.config.port,
      interval: self.config.interval,
      auth:
        self.config.authMode === "operator"
          ? { operatorId: self.config.operatorId }
          : undefined,
    }),
    self.log,
  );
  self.frame.on("change", () => self.refresh());
  self.rebuild();
  const press = (actionId, options) =>
    recorded.actions[actionId].callback({ options });
  const lit = (feedbackId, options) =>
    recorded.feedbacks[feedbackId].callback({ options });
  const errors = () =>
    recorded.log.filter(([level]) => level === "error").map(([, text]) => text);
  return { self, recorded, press, lit, errors };
}

async function rig(show = defaultShow(), config = {}) {
  const mock = createMockFrame(show);
  const port = await mock.listen();
  const h = harness(port, config);
  h.self.connect();
  await until("the module to connect", () => h.self.frame.state.connected);
  const done = async () => {
    h.self.frame.stop();
    await mock.close();
  };
  return { mock, show: mock.show, done, ...h };
}

const layer = (show, screen, id) =>
  show.screens[screen].layers.find((l) => l.id === id);
const sent = (mock, method) =>
  mock.calls.filter((c) => c.method === method).map((c) => c.params);

/* ------------------------------------------------------------ pure readers */

console.log("readers");

await test("a source's -<n> suffix is the frame's, not the name", () => {
  assert.equal(read.sourceName("PPT 1-6", 5), "PPT 1");
  assert.equal(read.sourceName("Cam-2", 5), "Cam-2");
  assert.equal(read.sourceName("-6", 5), "-6");
});

await test("content as a real E2 sends it", () => {
  const c = read.parseContent({
    Layers: [
      {
        id: 0,
        Name: "Layer1-A",
        LastSrcIdx: 5,
        PvwMode: 0,
        PgmMode: 1,
        Freeze: 0,
      },
      {
        id: 1,
        Name: "Layer1-A",
        LastSrcIdx: 5,
        PvwMode: 1,
        PgmMode: 0,
        Freeze: 0,
      },
    ],
    Transition: [
      { id: 0, TransTime: 30, TransPos: 0, ArmMode: 1 },
      { id: 1, TransTime: 30, TransPos: 0, ArmMode: 0 },
    ],
  });
  assert.equal(c.armed, true);
  assert.equal(c.transTime, 30);
  assert.deepEqual(read.pickLayer(c, "m1", "pvw"), { id: 1 });
  assert.deepEqual(read.pickLayer(c, "m1", "pgm"), { id: 0 });
  assert.equal(
    read.parseContent({ Layers: [] }).armed,
    null,
    "no Transition: armed is unknown, not false",
  );
});

await test("the layer picker never guesses", () => {
  const c = (a, b) => ({
    layers: [
      { id: 0, src: 1, pvw: a[0], pgm: a[1] },
      { id: 1, src: 1, pvw: b[0], pgm: b[1] },
    ],
  });
  assert.deepEqual(read.pickLayer(c([1, 0], [0, 1]), "m1", "pvw"), { id: 0 });
  assert.deepEqual(
    read.pickLayer(c([0, 0], [0, 0]), "m1", "pvw"),
    { id: 0 },
    "layer off: the A side",
  );
  assert.ok(
    read.pickLayer(c([0, 0], [0, 0]), "m1", "pgm").error,
    "program: nothing on program is an error",
  );
  assert.ok(
    read.pickLayer(c([0, 1], [0, 1]), "m1", "pvw").error,
    "both sides on program is an error",
  );
  assert.ok(
    read.pickLayer(undefined, "m1", "pvw").error,
    "screen not read is an error",
  );
  assert.ok(
    read.pickLayer(c([0, 0], [0, 0]), "m3", "pvw").error,
    "no such layer is an error",
  );
  assert.deepEqual(
    read.pickLayer(undefined, "s3", "pgm"),
    { id: 3 },
    "an exact entry needs no state",
  );
  assert.ok(read.pickLayer(c([0, 0], [0, 0]), "top", "pvw").error);
});

await test("one object where a list is expected still parses", () => {
  const f = read.parseFrame({
    System: {
      FrameCollection: {
        Frame: { Name: "E2", Version: "9.2", FrameTypeName: "E2-Gen2" },
      },
    },
  });
  assert.deepEqual(f, { name: "E2", version: "9.2", type: "E2-Gen2" });
  assert.equal(
    read.parseDestinations({
      ScreenDestination: { id: 0, Name: "A", Layers: 4 },
    }).screens.length,
    1,
  );
});

/* ------------------------------------------------------- against the mock */

console.log("module against the mock frame");

await test("connects, and the definitions follow the show", async () => {
  const t = await rig();
  try {
    await until("presets to build", () => t.recorded.presets?.route_s0_0);
    const { recorded } = t;
    assert.equal(recorded.status[0], "ok");
    assert.equal(recorded.values.frame_version, "9.2.0000");
    assert.equal(recorded.values.source_0_name, "PPT 1", "suffix stripped");
    assert.equal(recorded.values.screen_1_armed, "no");
    assert.ok(
      recorded.variableDefs.screen_0_l2_pgm &&
        !recorded.variableDefs.screen_2_l2_pgm,
      "layers per screen",
    );
    const names = recorded.structure.map((s) => s.name);
    for (const want of [
      "Transitions",
      "Arm",
      "Sources › Main",
      "Frame presets",
      "User keys › Breakout",
      "Sources › DSM 1 (aux)",
    ])
      assert.ok(names.includes(want), `section "${want}"`);
    for (const s of recorded.structure)
      for (const id of s.definitions)
        assert.ok(
          recorded.presets[id],
          `section ${s.id} lists ${id}, which exists`,
        );
  } finally {
    await t.done();
  }
});

await test("every preset key uses real actions and feedbacks, with every option given", async () => {
  const t = await rig();
  try {
    await until("presets to build", () => t.recorded.presets?.route_s0_0);
    const { actions, feedbacks, presets } = t.recorded;
    for (const [id, p] of Object.entries(presets)) {
      assert.match(
        p.style.text,
        /^[^$]*(\$\(em-front:[a-z0-9_]+\)[^$]*)*$/,
        `${id}: variables use the connection's label`,
      );
      for (const ref of p.style.text.matchAll(/\$\(em-front:([a-z0-9_]+)\)/g))
        assert.ok(
          t.recorded.variableDefs[ref[1]],
          `${id}: variable ${ref[1]} is defined`,
        );
      for (const a of p.steps.flatMap((s) => s.down)) {
        const def = actions[a.actionId];
        assert.ok(def, `${id}: action ${a.actionId}`);
        assert.deepEqual(
          Object.keys(a.options).sort(),
          def.options.map((o) => o.id).sort(),
          `${id}: options of ${a.actionId}`,
        );
      }
      for (const f of p.feedbacks) {
        const def = feedbacks[f.feedbackId];
        assert.ok(def, `${id}: feedback ${f.feedbackId}`);
        assert.deepEqual(
          Object.keys(f.options).sort(),
          def.options.map((o) => o.id).sort(),
          `${id}: options of ${f.feedbackId}`,
        );
      }
    }
  } finally {
    await t.done();
  }
});

await test("a source goes to preview on the side not on program, and tally follows", async () => {
  const t = await rig();
  try {
    const key = { screens: [0], layer: "m1", source: 3, bus: "pvw" };
    const tally = (bus, screens = [0]) =>
      t.lit("source_on", { source: 3, screens, layer: "any", bus });
    await t.press("route_layer", key);
    assert.deepEqual(sent(t.mock, "changeContent").at(-1), {
      id: 0,
      Layers: [{ id: 0, LastSrcIdx: 3, PvwMode: 1 }],
    });
    await until("preview tally", () => tally("pvw"));
    assert.equal(tally("pgm"), false);
    assert.equal(tally("pvw", [1]), false, "not on the other screen");
    assert.equal(tally("pvw", []), true, "no screens chosen means any");
    assert.equal(t.recorded.values.screen_0_l1_pvw, "VT 2");

    await t.press("take", {
      screens: [0],
      auxes: [],
      mode: "trans",
      settle: 0,
      restore: false,
    });
    await until("program tally", () => tally("pgm"));
    assert.equal(tally("pvw"), false);

    /* Layer 1-A is now on program, so the next preview change must land on B. */
    await t.press("take", {
      screens: [0],
      auxes: [],
      mode: "cut",
      settle: 0,
      restore: false,
    });
    await t.press("take", {
      screens: [0],
      auxes: [],
      mode: "cut",
      settle: 0,
      restore: false,
    });
    await t.press("route_layer", { ...key, source: 4 });
    assert.deepEqual(sent(t.mock, "changeContent").at(-1), {
      id: 0,
      Layers: [{ id: 1, LastSrcIdx: 4, PvwMode: 1 }],
    });
    assert.equal(layer(t.show, 0, 0).LastSrcIdx, 3, "program untouched");

    /* Straight to program: the side that is live, and no mode change. */
    await t.press("route_layer", { ...key, source: 6, bus: "pgm" });
    assert.deepEqual(sent(t.mock, "changeContent").at(-1), {
      id: 0,
      Layers: [{ id: 0, LastSrcIdx: 6 }],
    });
    assert.deepEqual(t.errors(), []);
  } finally {
    await t.done();
  }
});

await test("straight to program on a layer that is off is refused, in words", async () => {
  const t = await rig();
  try {
    await t.press("route_layer", {
      screens: [0, 1],
      layer: "m2",
      source: 1,
      bus: "pgm",
    });
    assert.equal(sent(t.mock, "changeContent").length, 0);
    assert.match(
      t.errors()[0],
      /Main: layer 2 is not on program; Breakout: layer 2 is not on program/,
    );
  } finally {
    await t.done();
  }
});

await test("a take moves only the chosen screen, whatever was armed", async () => {
  const t = await rig();
  try {
    /* Main and Stream start armed, Breakout not. Put something in preview everywhere. */
    await t.press("route_layer", {
      screens: [0, 1, 2],
      layer: "m1",
      source: 2,
      bus: "pvw",
    });
    await t.press("take", {
      screens: [1],
      auxes: [],
      mode: "cut",
      settle: 0,
      restore: false,
    });
    assert.deepEqual(sent(t.mock, "armUnarmDestination"), [
      { arm: 1, ScreenDestination: [{ id: 1 }], AuxDestination: [] },
      {
        arm: 0,
        ScreenDestination: [{ id: 0 }, { id: 2 }],
        AuxDestination: [{ id: 0 }, { id: 1 }],
      },
    ]);
    assert.equal(sent(t.mock, "cut").length, 1);
    assert.equal(layer(t.show, 1, 0).PgmMode, 1, "Breakout took");
    assert.equal(layer(t.show, 0, 0).PgmMode, 0, "Main did not");
    assert.equal(layer(t.show, 2, 0).PgmMode, 0, "Stream did not");
    await until(
      "arm feedback",
      () =>
        t.lit("screen_armed", { screen: 1 }) &&
        !t.lit("screen_armed", { screen: 0 }),
    );
  } finally {
    await t.done();
  }
});

await test("a take can put the arming back", async () => {
  const t = await rig();
  try {
    await t.press("take", {
      screens: [1],
      auxes: [],
      mode: "cut",
      settle: 0,
      restore: true,
    });
    assert.deepEqual(
      t.show.screens.map((x) => x.armed),
      [1, 0, 1],
    );
    assert.deepEqual(t.errors(), []);
  } finally {
    await t.done();
  }
});

await test("two takes pressed together do not interleave", async () => {
  const t = await rig();
  try {
    const a = t.press("take", {
      screens: [0],
      auxes: [],
      mode: "cut",
      settle: 60,
      restore: false,
    });
    const b = t.press("take", {
      screens: [1],
      auxes: [],
      mode: "cut",
      settle: 60,
      restore: false,
    });
    await Promise.all([a, b]);
    const order = t.mock.calls
      .filter((c) => ["armUnarmDestination", "cut"].includes(c.method))
      .map((c) => c.method);
    assert.deepEqual(order, [
      "armUnarmDestination",
      "armUnarmDestination",
      "cut",
      "armUnarmDestination",
      "armUnarmDestination",
      "cut",
    ]);
  } finally {
    await t.done();
  }
});

await test("arm: toggle, solo, and no toggling an aux", async () => {
  const t = await rig();
  try {
    await t.press("arm", { screens: [0, 1], auxes: [], mode: "toggle" });
    assert.deepEqual(
      t.show.screens.map((x) => x.armed),
      [0, 1, 1],
    );
    await t.press("arm", { screens: [2], auxes: [1], mode: "solo" });
    assert.deepEqual(
      t.show.screens.map((x) => x.armed),
      [0, 0, 1],
    );
    assert.deepEqual(
      t.show.auxes.map((x) => x.armed),
      [0, 1],
    );
    await t.press("arm", { screens: [], auxes: [0], mode: "toggle" });
    assert.match(t.errors()[0], /aux is armed, so it cannot be toggled/);
  } finally {
    await t.done();
  }
});

await test("a preset key lights by what the screens show, whoever transitions", async () => {
  const t = await rig();
  try {
    const on = (preset, bus) => t.lit("preset_on", { preset, bus });
    assert.equal(on(5, "pvw"), false, "never recalled: dark");
    await t.press("preset_recall", { preset: 5, bus: "pvw" });
    assert.deepEqual(sent(t.mock, "activatePreset").at(-1), { id: 5, type: 0 });
    assert.equal(on(5, "pvw"), true, "lit at once on the bus it went to");
    assert.equal(on(5, "pgm"), false);
    await until(
      "the variable",
      () => t.recorded.values.last_preset_pvw === "PPT 1 Main",
    );
    await until(
      "the picture to be remembered",
      () => t.self.frame.state.recalls[5].sigs.s0 != null,
    );
    assert.equal(on(5, "pvw"), true);

    /* Someone else transitions: straight to the frame, not through the module. */
    t.show.screens[0].armed = 1;
    await t.self.frame.rpc.read("allTrans", {});
    await until("the key to go red", () => on(5, "pgm") && !on(5, "pvw"));

    /* Another preset to preview, then a different source over it by hand. */
    await t.press("preset_recall", { preset: 6, bus: "pvw" });
    await until(
      "preset 6 remembered",
      () => t.self.frame.state.recalls[6].sigs.s0 != null,
    );
    assert.equal(on(6, "pvw"), true);
    assert.equal(on(5, "pgm"), true, "program still shows preset 5");
    await t.press("route_layer", {
      screens: [0],
      layer: "m1",
      source: 7,
      bus: "pvw",
    });
    await until("preset 6 to go dark", () => !on(6, "pvw"));
  } finally {
    await t.done();
  }
});

await test("two presets with the same picture: the later recall is the one lit", async () => {
  const show = defaultShow();
  show.presets.push({
    id: 20,
    Name: "PPT 1 again",
    presetSno: 9,
    look: { screens: { 0: { 1: 0 } }, auxes: {} },
  });
  const t = await rig(show);
  try {
    const on = (preset) => t.lit("preset_on", { preset, bus: "pvw" });
    await t.press("preset_recall", { preset: 5, bus: "pvw" });
    await t.press("preset_recall", { preset: 20, bus: "pvw" });
    await until(
      "both remembered",
      () => t.self.frame.state.recalls[20].sigs.s0 != null,
    );
    assert.equal(on(20), true);
    assert.equal(on(5), false);
  } finally {
    await t.done();
  }
});

await test("a preset over screens and an aux needs all of them", async () => {
  const t = await rig();
  try {
    const on = (bus) => t.lit("preset_on", { preset: 9, bus });
    await t.press("preset_recall", { preset: 9, bus: "pvw" });
    await until("remembered", () =>
      Object.values(t.self.frame.state.recalls[9].sigs).every((v) => v != null),
    );
    assert.deepEqual(t.self.frame.state.recalls[9].dests, ["s0", "s1", "a0"]);
    assert.equal(on("pvw"), true);
    await t.press("take", {
      screens: [0],
      auxes: [],
      mode: "cut",
      settle: 0,
      restore: false,
    });
    await sleep(250);
    assert.equal(
      on("pgm"),
      false,
      "only one of its three destinations is on program",
    );
    await t.press("take", {
      screens: [1],
      auxes: [0],
      mode: "cut",
      settle: 0,
      restore: false,
    });
    await until("all three on program", () => on("pgm"));
  } finally {
    await t.done();
  }
});

await test("a user key goes to the layer's preview side, per screen", async () => {
  const t = await rig();
  try {
    await t.press("route_layer", {
      screens: [0],
      layer: "m1",
      source: 1,
      bus: "pvw",
    });
    await t.press("take", {
      screens: [0],
      auxes: [],
      mode: "cut",
      settle: 0,
      restore: false,
    });
    /* No waiting for a poll: the key reads the screen itself before choosing a side. */
    await t.press("user_key", {
      key: 1,
      screens: [0, 1],
      layer: "m1",
      bus: "pvw",
    });
    assert.deepEqual(sent(t.mock, "recallUserKey"), [
      { id: 1, ScreenDestination: [{ id: 0 }], Layer: [{ id: 1 }] },
      { id: 1, ScreenDestination: [{ id: 1 }], Layer: [{ id: 0 }] },
    ]);
    await t.press("user_key", {
      key: 2,
      screens: [0],
      layer: "m1",
      bus: "pgm",
    });
    assert.deepEqual(t.show.appliedUserKeys.at(-1), {
      key: 2,
      screens: [0],
      layers: [0],
    });
    assert.deepEqual(t.errors(), []);
  } finally {
    await t.done();
  }
});

await test("a frame that wants plain numbers for a user key gets them, once found out", async () => {
  const show = defaultShow();
  show.plainUserKey = true;
  const t = await rig(show);
  try {
    await t.press("user_key", {
      key: 0,
      screens: [0],
      layer: "s2",
      bus: "pvw",
    });
    await t.press("user_key", {
      key: 0,
      screens: [1],
      layer: "s2",
      bus: "pvw",
    });
    assert.deepEqual(t.show.appliedUserKeys, [
      { key: 0, screens: [0], layers: [2] },
      { key: 0, screens: [1], layers: [2] },
    ]);
    assert.equal(
      sent(t.mock, "recallUserKey").length,
      3,
      "one refused try, then plain both times",
    );
    assert.deepEqual(t.errors(), []);
  } finally {
    await t.done();
  }
});

await test("an aux takes a source, and its tally reads back", async () => {
  const t = await rig();
  try {
    await t.press("route_aux", { auxes: [1], source: 6, bus: "pvw" });
    assert.deepEqual(sent(t.mock, "changeAuxContent"), [
      { id: 1, PvwLastSrcIndex: 6 },
    ]);
    await until("aux preview tally", () =>
      t.lit("aux_source_on", { aux: 1, source: 6, bus: "pvw" }),
    );
    assert.equal(
      t.lit("aux_source_on", { aux: 1, source: 6, bus: "pgm" }),
      false,
    );
    assert.equal(t.recorded.values.aux_1_pvw, "Cam 1");
  } finally {
    await t.done();
  }
});

await test("commands carry the operator id; reads do not", async () => {
  const show = defaultShow();
  show.operatorId = 2;
  const t = await rig(show, { authMode: "operator", operatorId: 2 });
  try {
    await t.press("take_armed", { mode: "cut" });
    assert.deepEqual(sent(t.mock, "cut"), [{ operatorId: 2 }]);
    assert.ok(
      sent(t.mock, "listContent").every((p) => p.operatorId === undefined),
    );
    assert.deepEqual(t.errors(), []);
  } finally {
    await t.done();
  }
});

await test("the frame's refusal reaches the log in its own words", async () => {
  const show = defaultShow();
  show.operatorId = 2;
  const t = await rig(show);
  try {
    await t.press("preset_recall", { preset: 5, bus: "pvw" });
    assert.match(
      t.errors()[0],
      /Recall preset: activatePreset: the frame refused \(success -1\): Operator not authorised/,
    );
    assert.equal(
      t.lit("preset_on", { preset: 5, bus: "pvw" }),
      false,
      "a refused recall lights nothing",
    );
  } finally {
    await t.done();
  }
});

await test("a frame without listUserKeys still connects", async () => {
  const mock = createMockFrame();
  const port = await mock.listen();
  /* Front the mock with a server that does not know listUserKeys. */
  const { default: http } = await import("node:http");
  const proxy = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      const msg = JSON.parse(body);
      res.writeHead(200, { "Content-Type": "application/json" });
      if (msg.method === "listUserKeys")
        return res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32601, message: 'Unknown RPC call "listUserKeys"' },
            id: msg.id,
          }),
        );
      const r = await fetch(`http://127.0.0.1:${port}/`, {
        method: "POST",
        body,
      });
      res.end(await r.text());
    });
  });
  await new Promise((r) => proxy.listen(0, "127.0.0.1", r));
  const h = harness(proxy.address().port);
  try {
    h.self.connect();
    await until("the module to connect", () => h.self.frame.state.connected);
    assert.equal(h.recorded.status[0], "ok");
    assert.deepEqual(h.self.frame.state.userKeys, []);
    assert.equal(
      h.recorded.log.filter(([l]) => l === "warn").length,
      1,
      "said once",
    );
  } finally {
    h.self.frame.stop();
    await new Promise((r) => proxy.close(r));
    await mock.close();
  }
});

await test("the frame going away: status says so, keys go dark, presses are refused", async () => {
  const t = await rig();
  try {
    await t.press("route_layer", {
      screens: [0],
      layer: "m1",
      source: 3,
      bus: "pvw",
    });
    const tally = () =>
      t.lit("source_on", { source: 3, screens: [], layer: "any", bus: "pvw" });
    await until("tally", tally);
    await t.mock.close();
    t.mock.close = async () => {};
    await until(
      "the module to notice",
      () => t.recorded.status[0] === "connection_failure",
    );
    assert.equal(tally(), false, "no tally from a frame that is not answering");
    assert.equal(t.lit("connected", {}), false);
    await t.press("take", {
      screens: [0],
      auxes: [],
      mode: "cut",
      settle: 0,
      restore: false,
    });
    assert.match(t.errors().at(-1), /Transition: /);
  } finally {
    await t.done();
  }
});

await test("no address: says so and does not poll", () => {
  const h = harness(1, { host: "" });
  h.self.connect();
  assert.deepEqual(h.recorded.status, [
    "bad_config",
    "Set the frame's address",
  ]);
  assert.ok(
    h.recorded.presets.status && h.recorded.presets.trans_armed,
    "the fixed keys exist with no frame",
  );
  h.self.frame.stop();
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.log(`  failed: ${f}`);
  process.exit(1);
}
process.exit(0);
