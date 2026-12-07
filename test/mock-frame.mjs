/**
 * A stand-in Event Master frame, for the tests and for building a page of
 * keys with no frame on the network:
 *
 *     npm run mock            (listens on 127.0.0.1:9999)
 *     PORT=9998 npm run mock
 *
 * Reply shapes are copied from a real E2 Gen 2 on firmware 9.2: source names
 * with a "-<n>" suffix, a mix layer as two entries, a two-entry Transition
 * list, a single Frame object, and the "Unknown RPC call" error. The show in
 * it is made up.
 *
 * What it does with a command is the module author's reading of the manual,
 * NOT a recording of a frame. It proves the module is self-consistent; it
 * does not prove the frame agrees.
 */

import http from "node:http";
import { fileURLToPath } from "node:url";

const SOURCES = [
  "PPT 1",
  "PPT 2",
  "VT 1",
  "VT 2",
  "Notes",
  "Clock",
  "Cam 1",
  "Cam 2",
];

function layerPair(n) {
  const base = { LastSrcIdx: -1, PvwMode: 0, PgmMode: 0, Freeze: 0 };
  return [
    { id: 2 * (n - 1), Name: `Layer${n}-A`, ...base },
    { id: 2 * (n - 1) + 1, Name: `Layer${n}-B`, ...base },
  ];
}

export function defaultShow() {
  return {
    screens: [
      {
        id: 0,
        Name: "Main",
        armed: 1,
        transTime: 30,
        layers: [...layerPair(1), ...layerPair(2)],
      },
      {
        id: 1,
        Name: "Breakout",
        armed: 0,
        transTime: 30,
        layers: [...layerPair(1), ...layerPair(2)],
      },
      {
        id: 2,
        Name: "Stream",
        armed: 1,
        transTime: 30,
        layers: [...layerPair(1)],
      },
    ],
    auxes: [
      { id: 0, Name: "DSM 1", pvw: 5, pgm: 5, armed: 0 },
      { id: 1, Name: "DSM 2", pvw: 4, pgm: 4, armed: 0 },
    ],
    sources: SOURCES.map((Name, id) => ({ id, Name })),
    /* look: screen id -> { mix layer -> source }, aux id -> source */
    presets: [
      {
        id: 5,
        Name: "PPT 1 Main",
        presetSno: 1,
        look: { screens: { 0: { 1: 0 } }, auxes: {} },
      },
      {
        id: 6,
        Name: "PPT 2 Main",
        presetSno: 2,
        look: { screens: { 0: { 1: 1 } }, auxes: {} },
      },
      {
        id: 7,
        Name: "VT 1 Main",
        presetSno: 3,
        look: { screens: { 0: { 1: 2 } }, auxes: {} },
      },
      {
        id: 8,
        Name: "PPT 1 Breakout",
        presetSno: 4,
        look: { screens: { 1: { 1: 0 } }, auxes: {} },
      },
      {
        id: 9,
        Name: "VT 1 everywhere",
        presetSno: 5,
        look: { screens: { 0: { 1: 2 }, 1: { 1: 2 } }, auxes: { 0: 2 } },
      },
    ],
    userKeys: [
      { id: 0, Name: "Full screen" },
      { id: 1, Name: "PIP right" },
      { id: 2, Name: "Lower third" },
    ],
    /** Take recallUserKey with plain numbers only, to exercise the fallback. */
    plainUserKey: false,
    /** Refuse every command unless it carries this operator id. */
    operatorId: null,
  };
}

const pairOf = (screen, mix) =>
  screen.layers.filter((l) => Math.floor(l.id / 2) + 1 === mix);

/** The side of a pair a preview change lands on: the one not on program. */
function previewSide(pair) {
  const off = pair.filter((l) => !l.PgmMode);
  return off.find((l) => l.PvwMode) ?? off[0];
}

function activatePreset(show, preset, type) {
  for (const [sid, mixes] of Object.entries(preset.look.screens)) {
    const screen = show.screens.find((x) => x.id === Number(sid));
    if (!screen) continue;
    const count = screen.layers.length / 2;
    for (let mix = 1; mix <= count; mix++) {
      const pair = pairOf(screen, mix);
      const src = mixes[mix];
      if (type === 1) {
        const live = pair.find((l) => l.PgmMode) ?? pair[0];
        if (src == null) for (const l of pair) l.PgmMode = 0;
        else Object.assign(live, { LastSrcIdx: src, PgmMode: 1 });
      } else {
        const side = previewSide(pair);
        for (const l of pair) l.PvwMode = 0;
        if (src != null && side)
          Object.assign(side, { LastSrcIdx: src, PvwMode: 1 });
      }
    }
  }
  for (const [aid, src] of Object.entries(preset.look.auxes)) {
    const aux = show.auxes.find((x) => x.id === Number(aid));
    if (aux) aux[type === 1 ? "pgm" : "pvw"] = src;
  }
}

/** Preview and program change places on every armed destination. */
function transition(show) {
  for (const screen of show.screens) {
    if (!screen.armed) continue;
    for (const l of screen.layers) {
      const { PvwMode, PgmMode } = l;
      l.PgmMode = PvwMode;
      l.PvwMode = PgmMode;
    }
  }
  for (const aux of show.auxes) {
    if (!aux.armed) continue;
    [aux.pvw, aux.pgm] = [aux.pgm, aux.pvw];
  }
}

const COMMANDS = new Set([
  "activatePreset",
  "allTrans",
  "cut",
  "armUnarmDestination",
  "changeContent",
  "changeAuxContent",
  "recallUserKey",
]);

function handle(show, calls, method, p) {
  calls.push({ method, params: p });
  if (
    COMMANDS.has(method) &&
    show.operatorId != null &&
    p.operatorId !== show.operatorId
  )
    return { success: -1, response: "Operator not authorised" };
  const ok = (response = null) => ({ success: 0, response });
  const bad = (response) => ({ success: -1, response });
  switch (method) {
    case "getFrameSettings":
      return ok({
        System: {
          id: 0,
          Name: "System1",
          Simulator: 1,
          FrameCollection: {
            id: 0,
            Frame: {
              id: "mock",
              Name: "Mock E2",
              Version: "9.2.0000",
              FrameType: 5,
              FrameTypeName: "E2-Gen2",
            },
          },
        },
      });
    case "listDestinations":
      return ok({
        ScreenDestination: show.screens.map((x) => ({
          id: x.id,
          Name: x.Name,
          HSize: 1920,
          VSize: 1080,
          Layers: x.layers.length,
          DestOutMapCol: { DestOutMap: [] },
        })),
        AuxDestination: show.auxes.map((x) => ({
          id: x.id,
          AuxStreamMode: 1,
          Name: x.Name,
          FrzMode: 0,
        })),
        SuperDestination: [],
        SuperAux: [],
      });
    case "listSources":
      return ok(
        show.sources.map((x) => ({
          id: x.id,
          Name: `${x.Name}-${x.id + 1}`,
          HSize: 1920,
          VSize: 1080,
          SrcType: 0,
          InputCfgIndex: x.id,
        })),
      );
    case "listPresets":
      return ok(
        show.presets.map(({ id, Name, presetSno }) => ({
          id,
          Name,
          presetSno,
          LockMode: 0,
        })),
      );
    case "listUserKeys":
      return ok(show.userKeys.map((k) => ({ ...k })));
    case "listDestinationsForPreset": {
      const preset = show.presets.find((x) => x.id === p.id);
      if (!preset) return bad("No such preset");
      return ok({
        id: preset.id,
        Name: preset.Name,
        LockMode: 0,
        presetSno: preset.presetSno,
        ScreenDest: Object.keys(preset.look.screens).map((id) => ({
          id: Number(id),
        })),
        AuxDest: Object.keys(preset.look.auxes).map((id) => ({
          id: Number(id),
        })),
      });
    }
    case "listContent": {
      const screen = show.screens.find((x) => x.id === p.id);
      if (!screen) return bad("No such destination");
      return ok({
        id: screen.id,
        Name: screen.Name,
        IsActive: screen.armed,
        BGLyr: [],
        Layers: screen.layers.map((l) => ({
          ...l,
          LinkLayerId: -1,
          LinkDestId: -1,
          Capacity: 1,
        })),
        Transition: [
          {
            id: 0,
            TransTime: screen.transTime,
            TransPos: 0,
            ArmMode: screen.armed,
          },
          { id: 1, TransTime: screen.transTime, TransPos: 0, ArmMode: 0 },
        ],
      });
    }
    case "listAuxContent": {
      const aux = show.auxes.find((x) => x.id === p.id);
      if (!aux) return bad("No such destination");
      return ok({
        id: aux.id,
        Name: aux.Name,
        PvwLastSrcIndex: aux.pvw,
        PgmLastSrcIndex: aux.pgm,
      });
    }
    case "activatePreset": {
      const preset = show.presets.find((x) => x.id === p.id);
      if (!preset) return bad("No such preset");
      activatePreset(show, preset, p.type === 1 ? 1 : 0);
      return ok();
    }
    case "allTrans":
    case "cut":
      transition(show);
      return ok();
    case "armUnarmDestination":
      for (const d of p.ScreenDestination || []) {
        const screen = show.screens.find((x) => x.id === d.id);
        if (screen) screen.armed = p.arm ? 1 : 0;
      }
      for (const d of p.AuxDestination || []) {
        const aux = show.auxes.find((x) => x.id === d.id);
        if (aux) aux.armed = p.arm ? 1 : 0;
      }
      return ok();
    case "changeContent": {
      const screen = show.screens.find((x) => x.id === p.id);
      if (!screen) return bad("No such destination");
      for (const change of p.Layers || []) {
        const l = screen.layers.find((x) => x.id === change.id);
        if (!l) return bad("No such layer");
        for (const f of ["LastSrcIdx", "PvwMode", "PgmMode", "Freeze"])
          if (change[f] != null) l[f] = change[f];
      }
      return ok();
    }
    case "changeAuxContent": {
      const aux = show.auxes.find((x) => x.id === p.id);
      if (!aux) return bad("No such destination");
      if (p.PvwLastSrcIndex != null) aux.pvw = p.PvwLastSrcIndex;
      if (p.PgmLastSrcIndex != null) aux.pgm = p.PgmLastSrcIndex;
      return ok();
    }
    case "recallUserKey": {
      const plain = typeof p.ScreenDestination?.[0] === "number";
      if (plain !== show.plainUserKey) return bad("Invalid parameters");
      if (!show.userKeys.some((k) => k.id === p.id))
        return bad("No such user key");
      const num = (v) => (typeof v === "number" ? v : v.id);
      show.appliedUserKeys = show.appliedUserKeys || [];
      show.appliedUserKeys.push({
        key: p.id,
        screens: p.ScreenDestination.map(num),
        layers: p.Layer.map(num),
      });
      return ok();
    }
    default:
      return null;
  }
}

export function createMockFrame(show = defaultShow()) {
  const calls = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      let msg;
      try {
        msg = JSON.parse(body);
      } catch {
        res.writeHead(400).end();
        return;
      }
      const result = handle(show, calls, msg.method, msg.params || {});
      const reply =
        result === null
          ? {
              jsonrpc: "2.0",
              error: {
                code: -32601,
                message: `Unknown RPC call "${msg.method}"`,
              },
              id: msg.id,
            }
          : { jsonrpc: "2.0", result, id: msg.id };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(reply));
    });
  });
  return {
    show,
    calls,
    server,
    listen: (port = 0, host = "127.0.0.1") =>
      new Promise((resolve) =>
        server.listen(port, host, () => resolve(server.address().port)),
      ),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const frame = createMockFrame();
  const port = await frame.listen(Number(process.env.PORT) || 9999);
  console.log(
    `Mock Event Master frame on 127.0.0.1:${port}. Point the connection at 127.0.0.1.`,
  );
}
