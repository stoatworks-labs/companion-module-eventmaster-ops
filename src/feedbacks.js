import { combineRgb } from "@companion-module/base";

import * as choose from "./choices.js";
import * as read from "./state.js";

/**
 * Feedbacks. Every one is boolean and every one is false when the fact is
 * not known: not connected, a screen not read yet, a preset this connection
 * never recalled. A key lit on a guess is worse than a dark one.
 */

const WHITE = combineRgb(255, 255, 255);
const GREEN = combineRgb(0, 150, 60);
const RED = combineRgb(200, 30, 30);
const AMBER = combineRgb(220, 150, 0);
const BLACK = combineRgb(0, 0, 0);

const style = (bgcolor, color = WHITE) => ({ bgcolor, color });
const first = (list, fallback = 0) => list[0]?.id ?? fallback;

export default function UpdateFeedbacks(self) {
  const s = () => self.frame.state;
  const live = () => s().connected;
  const screens = choose.screens(s());
  const auxes = choose.auxes(s());
  const sources = choose.sources(s());
  const presets = choose.presets(s());

  const sourceField = {
    type: "dropdown",
    id: "source",
    label: "Source",
    default: first(sources),
    choices: sources,
    allowCustom: true,
    minChoicesForSearch: 8,
  };
  const busField = (choices = choose.TALLY_BUS) => ({
    type: "dropdown",
    id: "bus",
    label: "On",
    default: "pgm",
    choices,
  });

  self.setFeedbackDefinitions({
    source_on: {
      type: "boolean",
      name: "Source: Is on a screen",
      description:
        "Read from the frame, so it is right whoever put the source there.",
      defaultStyle: style(RED),
      options: [
        sourceField,
        {
          type: "multidropdown",
          id: "screens",
          label: "Screens (none chosen = any screen)",
          default: [],
          choices: screens,
        },
        {
          type: "dropdown",
          id: "layer",
          label: "Layer",
          default: "any",
          choices: [{ id: "any", label: "Any layer" }, ...choose.layers(s())],
        },
        busField(),
      ],
      callback: (fb) => live() && read.sourceOn(s(), fb.options),
    },

    aux_source_on: {
      type: "boolean",
      name: "Source: Is on an aux",
      defaultStyle: style(RED),
      options: [
        {
          type: "dropdown",
          id: "aux",
          label: "Aux",
          default: first(auxes),
          choices: auxes,
          allowCustom: true,
        },
        sourceField,
        busField(),
      ],
      callback: (fb) => live() && read.auxSourceOn(s(), fb.options),
    },

    preset_on: {
      type: "boolean",
      name: "Preset: Is what its screens show",
      description:
        "Lit while the screens still show what this preset put there. Only for presets recalled from this connection: the frame cannot be asked which preset is up.",
      defaultStyle: style(GREEN),
      options: [
        {
          type: "dropdown",
          id: "preset",
          label: "Preset",
          default: first(presets),
          choices: presets,
          allowCustom: true,
          minChoicesForSearch: 8,
        },
        busField(choose.TALLY_BUS.slice(0, 2)),
      ],
      callback: (fb) =>
        live() && read.presetOn(s(), fb.options.preset, fb.options.bus),
    },

    screen_armed: {
      type: "boolean",
      name: "Screen: Is armed",
      defaultStyle: style(AMBER, BLACK),
      options: [
        {
          type: "dropdown",
          id: "screen",
          label: "Screen",
          default: first(screens),
          choices: screens,
          allowCustom: true,
        },
      ],
      callback: (fb) =>
        live() && read.screenArmed(s(), fb.options.screen) === true,
    },

    connected: {
      type: "boolean",
      name: "Frame: Is answering",
      defaultStyle: style(GREEN),
      options: [],
      callback: () => live(),
    },
  });
}
