import { mixCount } from "./state.js";

/**
 * Dropdown choices, built from what the frame has.
 *
 * Every dropdown that takes one also sets `allowCustom`, so a key can be
 * programmed by id before the frame is on the network.
 */

export const BUS = [
  { id: "pvw", label: "Preview" },
  { id: "pgm", label: "Program (live at once)" },
];

export const TALLY_BUS = [
  { id: "pvw", label: "Preview" },
  { id: "pgm", label: "Program" },
  { id: "either", label: "Preview or program" },
];

export const screens = (s) =>
  s.screens.map((x) => ({ id: x.id, label: x.name }));
export const auxes = (s) => s.auxes.map((x) => ({ id: x.id, label: x.name }));
export const sources = (s) =>
  s.sources.map((x) => ({ id: x.id, label: x.name }));
export const presets = (s) =>
  s.presets.map((x) => ({
    id: x.id,
    label: `${Number.isInteger(x.sno) ? x.sno : x.sno.toFixed(2)}  ${x.name}`,
  }));
export const userKeys = (s) =>
  s.userKeys.map((x) => ({ id: x.id, label: x.name }));

/**
 * "Layer 2" is mix layer 2, with the module choosing the A or B side for the
 * bus. The exact entries follow for split layers and special cases.
 */
export function layers(s) {
  const most = Math.max(2, ...s.screens.map(mixCount));
  const out = [];
  for (let n = 1; n <= most; n++)
    out.push({ id: `m${n}`, label: `Layer ${n}` });
  for (let n = 1; n <= most; n++) {
    out.push({
      id: `s${2 * (n - 1)}`,
      label: `Layer ${n}-A only (id ${2 * (n - 1)})`,
    });
    out.push({
      id: `s${2 * (n - 1) + 1}`,
      label: `Layer ${n}-B only (id ${2 * (n - 1) + 1})`,
    });
  }
  return out;
}
