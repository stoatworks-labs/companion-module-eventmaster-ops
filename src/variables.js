import * as read from "./state.js";

/**
 * Variables.
 *
 * A fixed few for the frame, then names and what-is-where per screen, aux,
 * source, preset and user key. Those come and go with the show, so the
 * definitions are rebuilt when its shape changes (`shapeKey` in main.js),
 * not on every poll.
 *
 * Ids use the frame's own ids (screen_0_…), which do not move when
 * something is renamed. Base 2.x wants the definitions as an object keyed
 * by id; an array throws and leaves the connection empty.
 */

const FIXED = {
  connected: "The frame is answering (yes/no)",
  frame_name: "Frame: name",
  frame_version: "Frame: firmware version",
  frame_type: "Frame: model",
  last_preset_pvw: "Preset last recalled to preview from here, name",
  last_preset_pgm: "Preset last recalled to program from here, name",
};

export function variableDefinitions(s) {
  const defs = {};
  for (const [id, name] of Object.entries(FIXED)) defs[id] = { name };
  for (const x of s.screens) {
    defs[`screen_${x.id}_name`] = { name: `Screen ${x.name}: name` };
    defs[`screen_${x.id}_armed`] = { name: `Screen ${x.name}: armed (yes/no)` };
    for (let n = 1; n <= read.mixCount(x); n++) {
      defs[`screen_${x.id}_l${n}_pvw`] = {
        name: `Screen ${x.name}: layer ${n} source in preview`,
      };
      defs[`screen_${x.id}_l${n}_pgm`] = {
        name: `Screen ${x.name}: layer ${n} source on program`,
      };
    }
  }
  for (const x of s.auxes) {
    defs[`aux_${x.id}_name`] = { name: `Aux ${x.name}: name` };
    defs[`aux_${x.id}_pvw`] = { name: `Aux ${x.name}: source in preview` };
    defs[`aux_${x.id}_pgm`] = { name: `Aux ${x.name}: source on program` };
  }
  for (const x of s.sources)
    defs[`source_${x.id}_name`] = { name: `Source ${x.id}: name (${x.name})` };
  for (const x of s.presets)
    defs[`preset_${x.id}_name`] = { name: `Preset ${x.sno}: name (${x.name})` };
  for (const x of s.userKeys)
    defs[`userkey_${x.id}_name`] = {
      name: `User key ${x.id}: name (${x.name})`,
    };
  return defs;
}

export function variableValues(s) {
  const yes = (v) => (v == null ? "" : v ? "yes" : "no");
  const v = {
    connected: yes(s.connected),
    frame_name: s.frame.name,
    frame_version: s.frame.version,
    frame_type: s.frame.type,
    last_preset_pvw: read.presetLabel(s, s.lastRecall.pvw),
    last_preset_pgm: read.presetLabel(s, s.lastRecall.pgm),
  };
  for (const x of s.screens) {
    v[`screen_${x.id}_name`] = x.name;
    v[`screen_${x.id}_armed`] = yes(read.screenArmed(s, x.id));
    for (let n = 1; n <= read.mixCount(x); n++) {
      v[`screen_${x.id}_l${n}_pvw`] = read.sourceLabel(
        s,
        read.layerSource(s, x.id, n, "pvw"),
      );
      v[`screen_${x.id}_l${n}_pgm`] = read.sourceLabel(
        s,
        read.layerSource(s, x.id, n, "pgm"),
      );
    }
  }
  for (const x of s.auxes) {
    v[`aux_${x.id}_name`] = x.name;
    v[`aux_${x.id}_pvw`] = read.sourceLabel(s, s.aux[x.id]?.pvw ?? -1);
    v[`aux_${x.id}_pgm`] = read.sourceLabel(s, s.aux[x.id]?.pgm ?? -1);
  }
  for (const x of s.sources) v[`source_${x.id}_name`] = x.name;
  for (const x of s.presets) v[`preset_${x.id}_name`] = x.name;
  for (const x of s.userKeys) v[`userkey_${x.id}_name`] = x.name;
  return v;
}

export default function UpdateVariableDefinitions(self) {
  self.setVariableDefinitions(variableDefinitions(self.frame.state));
}

export function refreshVariables(self) {
  self.setVariableValues(variableValues(self.frame.state));
}
