import * as choose from "./choices.js";

/**
 * Actions. Each one hands the frame link a plain request and logs the
 * sentence it throws; nothing here knows the wire format.
 */

const first = (list, fallback = 0) => list[0]?.id ?? fallback;

export default function UpdateActions(self) {
  const s = self.frame.state;
  const screens = choose.screens(s);
  const auxes = choose.auxes(s);
  const sources = choose.sources(s);
  const presets = choose.presets(s);
  const userKeys = choose.userKeys(s);
  const layers = choose.layers(s);

  /** Run a command; a refusal goes to the log in the frame's own words. */
  const run = (what, job) => async (action) => {
    try {
      await job(action.options);
    } catch (e) {
      self.log("error", `${what}: ${e.message}`);
    }
  };

  const screensField = (label = "Screens") => ({
    type: "multidropdown",
    id: "screens",
    label,
    default: screens.length ? [screens[0].id] : [],
    choices: screens,
  });
  const auxesField = (label = "Auxes") => ({
    type: "multidropdown",
    id: "auxes",
    label,
    default: [],
    choices: auxes,
  });
  const layerField = {
    type: "dropdown",
    id: "layer",
    label: "Layer",
    default: "m1",
    choices: layers,
    tooltip:
      "Layer n picks the A or B side for you: the side not on program for Preview, the side on program for Program.",
  };
  const busField = (label = "Into") => ({
    type: "dropdown",
    id: "bus",
    label,
    default: "pvw",
    choices: choose.BUS,
  });
  const sourceField = {
    type: "dropdown",
    id: "source",
    label: "Source",
    default: first(sources),
    choices: sources,
    allowCustom: true,
    minChoicesForSearch: 8,
  };

  self.setActionDefinitions({
    preset_recall: {
      name: "Preset: Recall",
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
        busField("To"),
      ],
      callback: run("Recall preset", (o) =>
        self.frame.recallPreset(o.preset, o.bus),
      ),
    },

    take: {
      name: "Transition: These destinations only",
      description:
        "Arms the chosen screens and auxes, unarms the rest, then transitions or cuts. One key per screen replaces arm, wait, trans.",
      options: [
        screensField(),
        auxesField(),
        {
          type: "dropdown",
          id: "mode",
          label: "Do",
          default: "trans",
          choices: [
            { id: "trans", label: "Transition" },
            { id: "cut", label: "Cut" },
          ],
        },
        {
          type: "number",
          id: "settle",
          label: "Wait after arming (ms)",
          default: 200,
          min: 0,
          max: 2000,
        },
        {
          type: "checkbox",
          id: "restore",
          label: "Put the screens' arming back afterwards",
          default: false,
        },
      ],
      callback: run("Transition", (o) => self.frame.take(o)),
    },

    take_armed: {
      name: "Transition: Whatever is armed",
      options: [
        {
          type: "dropdown",
          id: "mode",
          label: "Do",
          default: "trans",
          choices: [
            { id: "trans", label: "Transition" },
            { id: "cut", label: "Cut" },
          ],
        },
      ],
      callback: run("Transition", (o) => self.frame.takeArmed(o.mode)),
    },

    arm: {
      name: "Arm: Destinations",
      options: [
        screensField(),
        auxesField(),
        {
          type: "dropdown",
          id: "mode",
          label: "Do",
          default: "toggle",
          choices: [
            { id: "toggle", label: "Toggle (screens only)" },
            { id: "arm", label: "Arm" },
            { id: "unarm", label: "Unarm" },
            { id: "solo", label: "Arm these, unarm every other" },
          ],
        },
      ],
      callback: run("Arm", (o) => self.frame.arm(o)),
    },

    route_layer: {
      name: "Layer: Put a source on it",
      description:
        "Changes only the layer's source. Its size and position stay as they are.",
      options: [screensField(), layerField, sourceField, busField()],
      callback: run("Source to layer", (o) => self.frame.routeLayer(o)),
    },

    route_aux: {
      name: "Aux: Put a source on it",
      options: [
        { ...auxesField(), default: auxes.length ? [auxes[0].id] : [] },
        sourceField,
        busField(),
      ],
      callback: run("Source to aux", (o) => self.frame.routeAux(o)),
    },

    user_key: {
      name: "Layer: Apply a user key",
      options: [
        {
          type: "dropdown",
          id: "key",
          label: "User key",
          default: first(userKeys),
          choices: userKeys,
          allowCustom: true,
          minChoicesForSearch: 8,
        },
        screensField(),
        layerField,
        busField("On the layer's side in"),
      ],
      callback: run("User key", (o) => self.frame.applyUserKey(o)),
    },
  });
}
