import { combineRgb } from "@companion-module/base";

/**
 * Presets: ready-made keys, built from what the frame has and dragged from
 * Companion's preset panel. (Companion's "presets" are keys; the frame's
 * presets are looks. The section names keep them apart.)
 *
 * `setPresetDefinitions` takes TWO arguments in base 2.x: the sections, then
 * the definitions.
 *
 * Key text reads names through variables built from `self.label`, so a key
 * follows a rename on the frame, and a second frame's keys read their own
 * connection.
 *
 * Tally colours are the same on every key: green in preview, red on program.
 * Program is listed last so it wins when a source is on both.
 */

const WHITE = combineRgb(255, 255, 255);
const BLACK = combineRgb(0, 0, 0);
const DARK = combineRgb(24, 28, 34);
const GREEN = combineRgb(0, 150, 60);
const RED = combineRgb(200, 30, 30);
const AMBER = combineRgb(220, 150, 0);
const BLUE = combineRgb(30, 90, 180);
const GREY = combineRgb(70, 70, 70);

const SETTLE_MS = 200;

const key = (name, text, bgcolor, down, feedbacks = [], size = "auto") => ({
  type: "simple",
  name,
  style: { text, size, color: WHITE, bgcolor },
  steps: [{ down, up: [] }],
  feedbacks,
});
const act = (actionId, options = {}) => ({ actionId, options });
const fb = (feedbackId, options, bgcolor, color = WHITE) => ({
  feedbackId,
  options,
  style: { bgcolor, color },
});

export default function UpdatePresets(self) {
  const v = (id) => `$(${self.label}:${id})`;
  const s = self.frame.state;
  const presets = {};
  const sections = [];
  const section = (id, name, description, ids) => {
    if (ids.length) sections.push({ id, name, description, definitions: ids });
  };

  /* Every option an action has, so a key never leans on a default. */
  const take = (screens, auxes, mode) =>
    act("take", { screens, auxes, mode, settle: SETTLE_MS, restore: false });
  const tally = (source, screens) => [
    fb("source_on", { source, screens, layer: "any", bus: "pvw" }, GREEN),
    fb("source_on", { source, screens, layer: "any", bus: "pgm" }, RED),
  ];

  /* ------------------------------------------------- per-screen takes */
  const takes = [];
  for (const x of s.screens) {
    const name = v(`screen_${x.id}_name`);
    presets[`trans_s${x.id}`] = key(
      `Transition ${x.name} only`,
      `TRANS\n${name}`,
      RED,
      [take([x.id], [], "trans")],
    );
    presets[`cut_s${x.id}`] = key(`Cut ${x.name} only`, `CUT\n${name}`, BLUE, [
      take([x.id], [], "cut"),
    ]);
    takes.push(`trans_s${x.id}`, `cut_s${x.id}`);
  }
  if (s.screens.length > 1) {
    const all = s.screens.map((x) => x.id);
    presets.trans_all = key("Transition every screen", "TRANS\nALL", RED, [
      take(all, [], "trans"),
    ]);
    presets.cut_all = key("Cut every screen", "CUT\nALL", BLUE, [
      take(all, [], "cut"),
    ]);
    takes.push("trans_all", "cut_all");
  }
  presets.trans_armed = key(
    "Transition whatever is armed",
    "TRANS\nARMED",
    GREY,
    [act("take_armed", { mode: "trans" })],
  );
  presets.cut_armed = key("Cut whatever is armed", "CUT\nARMED", GREY, [
    act("take_armed", { mode: "cut" }),
  ]);
  takes.push("trans_armed", "cut_armed");
  section(
    "takes",
    "Transitions",
    "Transition or cut one screen and no other: the key arms it, unarms the rest and fires.",
    takes,
  );

  /* -------------------------------------------------------------- arm */
  const arms = [];
  for (const x of s.screens) {
    presets[`arm_s${x.id}`] = key(
      `Arm ${x.name}`,
      `ARM\n${v(`screen_${x.id}_name`)}`,
      DARK,
      [act("arm", { screens: [x.id], auxes: [], mode: "toggle" })],
      [fb("screen_armed", { screen: x.id }, AMBER, BLACK)],
    );
    presets[`solo_s${x.id}`] = key(
      `Arm ${x.name} and no other`,
      `ONLY\n${v(`screen_${x.id}_name`)}`,
      DARK,
      [act("arm", { screens: [x.id], auxes: [], mode: "solo" })],
      [fb("screen_armed", { screen: x.id }, AMBER, BLACK)],
    );
    arms.push(`arm_s${x.id}`, `solo_s${x.id}`);
  }
  section("arm", "Arm", "Amber while the screen is armed.", arms);

  /* ------------------------------------------- sources, screen by screen */
  for (const x of s.screens) {
    const keys = [];
    for (const src of s.sources) {
      const id = `route_s${x.id}_${src.id}`;
      presets[id] = key(
        `${src.name} to ${x.name}, layer 1, preview`,
        `${v(`source_${src.id}_name`)}\n› ${v(`screen_${x.id}_name`)}`,
        DARK,
        [
          act("route_layer", {
            screens: [x.id],
            layer: "m1",
            source: src.id,
            bus: "pvw",
          }),
        ],
        tally(src.id, [x.id]),
      );
      keys.push(id);
    }
    section(
      `route_s${x.id}`,
      `Sources › ${x.name}`,
      `Put a source on layer 1 of ${x.name} in preview. Green in preview, red on program. Edit a key for another layer, or for straight to program.`,
      keys,
    );
  }

  /* -------------------------------------------------- the frame's presets */
  const looks = [];
  for (const p of s.presets) {
    const id = `preset_${p.id}`;
    presets[id] = key(
      `Recall ${p.name} to preview`,
      v(`preset_${p.id}_name`),
      DARK,
      [act("preset_recall", { preset: p.id, bus: "pvw" })],
      [
        fb("preset_on", { preset: p.id, bus: "pvw" }, GREEN),
        fb("preset_on", { preset: p.id, bus: "pgm" }, RED),
      ],
    );
    looks.push(id);
  }
  section(
    "looks",
    "Frame presets",
    "Recall to preview. Green while the preset is what preview shows, red once it is on program.",
    looks,
  );

  /* ------------------------------------------------------------ user keys */
  for (const x of s.screens) {
    const keys = [];
    for (const k of s.userKeys) {
      const id = `userkey_s${x.id}_${k.id}`;
      presets[id] = key(
        `${k.name} on ${x.name}, layer 1, preview`,
        `${v(`userkey_${k.id}_name`)}\n› ${v(`screen_${x.id}_name`)}`,
        DARK,
        [
          act("user_key", {
            key: k.id,
            screens: [x.id],
            layer: "m1",
            bus: "pvw",
          }),
        ],
      );
      keys.push(id);
    }
    section(
      `userkeys_s${x.id}`,
      `User keys › ${x.name}`,
      `Apply a user key to layer 1 of ${x.name}, on its preview side. Edit a key for another layer.`,
      keys,
    );
  }

  /* ----------------------------------------------------------------- auxes */
  for (const a of s.auxes) {
    const keys = [];
    for (const src of s.sources) {
      const id = `aux_a${a.id}_${src.id}`;
      const options = { aux: a.id, source: src.id };
      presets[id] = key(
        `${src.name} to ${a.name}, preview`,
        `${v(`source_${src.id}_name`)}\n› ${v(`aux_${a.id}_name`)}`,
        DARK,
        [act("route_aux", { auxes: [a.id], source: src.id, bus: "pvw" })],
        [
          fb("aux_source_on", { ...options, bus: "pvw" }, GREEN),
          fb("aux_source_on", { ...options, bus: "pgm" }, RED),
        ],
      );
      keys.push(id);
    }
    if (keys.length) {
      presets[`trans_a${a.id}`] = key(
        `Transition ${a.name} only`,
        `TRANS\n${v(`aux_${a.id}_name`)}`,
        RED,
        [take([], [a.id], "trans")],
      );
      keys.push(`trans_a${a.id}`);
    }
    section(
      `aux_a${a.id}`,
      `Sources › ${a.name} (aux)`,
      `Put a source on ${a.name} in preview, then transition it.`,
      keys,
    );
  }

  /* ---------------------------------------------------------------- status */
  presets.status = key(
    "Frame answering (display)",
    `${v("frame_name")}\n${v("frame_version")}`,
    RED,
    [],
    [fb("connected", {}, GREEN)],
  );
  section("status", "Status", "Green while the frame answers.", ["status"]);

  self.setPresetDefinitions(sections, presets);
}
