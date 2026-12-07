import { InstanceBase, InstanceStatus } from "@companion-module/base";
import { UpgradeScripts } from "./upgrades.js";
import UpdateActions from "./actions.js";
import UpdateFeedbacks from "./feedbacks.js";
import UpdateVariableDefinitions, { refreshVariables } from "./variables.js";
import UpdatePresets from "./presets.js";
import { Frame } from "./frame.js";
import { aboutField } from "./about-field.js";

/**
 * What the definitions are built from: the names in the dropdowns and the
 * things that each get variables and keys. A change here rebuilds the
 * definitions; anything else only refreshes values and feedbacks.
 */
function shapeKey(s) {
  return JSON.stringify([s.screens, s.auxes, s.sources, s.presets, s.userKeys]);
}

function authOf(config) {
  if (config?.authMode === "operator")
    return { operatorId: Number.parseInt(config.operatorId, 10) || 0 };
  if (config?.authMode === "super" && config.password)
    return { password: String(config.password) };
  return undefined;
}

export default class ModuleInstance extends InstanceBase {
  constructor(internal) {
    super(internal);
    this.shape = null;
    this.frame = new Frame(
      () => ({
        host: String(this.config?.host || "").trim(),
        port: this.config?.port,
        interval: this.config?.interval,
        auth: authOf(this.config),
      }),
      (level, text) => this.log(level, text),
    );
    this.frame.on("change", () => this.refresh());
  }

  async init(config) {
    this.config = config;
    this.rebuild();
    this.connect();
  }

  async destroy() {
    this.frame.stop();
  }

  async configUpdated(config) {
    this.config = config;
    this.connect();
    this.rebuild();
  }

  connect() {
    if (!String(this.config?.host || "").trim()) {
      this.frame.stop();
      this.updateStatus(InstanceStatus.BadConfig, "Set the frame's address");
      return;
    }
    this.updateStatus(InstanceStatus.Connecting);
    this.frame.start();
  }

  rebuild() {
    this.shape = shapeKey(this.frame.state);
    UpdateActions(this);
    UpdateFeedbacks(this);
    UpdateVariableDefinitions(this);
    UpdatePresets(this);
    refreshVariables(this);
    this.checkAllFeedbacks();
  }

  refresh() {
    const s = this.frame.state;
    if (shapeKey(s) !== this.shape) this.rebuild();
    else {
      refreshVariables(this);
      this.checkAllFeedbacks();
    }
    if (s.connected) this.updateStatus(InstanceStatus.Ok);
    else
      this.updateStatus(
        InstanceStatus.ConnectionFailure,
        s.error || "Not connected",
      );
  }

  getConfigFields() {
    return [
      {
        type: "static-text",
        id: "info",
        width: 12,
        label: "Connection",
        value:
          "The frame's own address, as shown in Event Master Toolset. The module uses the frame's JSON-RPC port (9999) and needs nothing switched on. It reads the screens several times a second and never changes anything until a key is pressed.",
      },
      {
        type: "textinput",
        id: "host",
        label: "Frame address",
        width: 8,
        default: "",
      },
      {
        type: "number",
        id: "port",
        label: "Port",
        width: 4,
        default: 9999,
        min: 1,
        max: 65535,
      },
      {
        type: "number",
        id: "interval",
        label: "Read the screens every (ms)",
        width: 6,
        default: 500,
        min: 100,
        max: 5000,
        tooltip:
          "How often tally is refreshed. The screens are also read straight after every key press.",
      },
      {
        type: "dropdown",
        id: "authMode",
        label: "Multi-operator mode",
        width: 6,
        default: "none",
        choices: [
          { id: "none", label: "Off on the frame" },
          { id: "operator", label: "Act as an operator" },
          { id: "super", label: "Act as the super user" },
        ],
        disableAutoExpression: true,
      },
      {
        type: "number",
        id: "operatorId",
        label: "Operator id",
        width: 6,
        default: 0,
        min: 0,
        max: 32,
        isVisibleExpression: "$(options:authMode) == 'operator'",
      },
      {
        type: "textinput",
        id: "password",
        label: "Super user password",
        width: 6,
        default: "",
        isVisibleExpression: "$(options:authMode) == 'super'",
      },
      aboutField(),
    ];
  }
}

export { UpgradeScripts };
