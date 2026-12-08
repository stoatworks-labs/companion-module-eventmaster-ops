# What has and has not been run

Be exact here. A show depends on it.

## Run

- `npm test`: the readers, and the whole module against `test/mock-frame.mjs`, 23 checks.
- `npm run package`: Companion's packager builds `eventmaster-ops-0.1.1.tgz`.
- **Loaded into Companion 5.1.2** (2026-12-08), the packaged build, in a separate instance with
  its own config, pointed at `test/mock-frame.mjs`. The connection goes green, the settings
  panel renders, all 73 presets appear with the mock's names, keys dragged to a page route
  sources, transition one screen, recall presets and arm, and the tally, preset and arm
  colours follow. The screenshots in `docs/screenshots/` are from that run. This proves the
  module against Companion, not against a frame.
- That run found that 0.1.0 listed itself as "Barco: Event Master", the same name as the
  Bitfocus module. 0.1.1 lists as "Barco: EventMaster Ops".

## Not run

- **Nothing has been sent to a real frame.** 0.1.0 was written on 2026-12-07 during a live
  show, with the frame off limits.
- User keys and aux keys were placed but not pressed in the Companion run above.

## Where the knowledge comes from

Reads are solid: the reply shapes are from a real E2 Gen 2 on firmware 9.2.6373 (read-only
capture, 2026-10-06), and the mock replays those shapes. That covers `listDestinations`,
`listSources`, `listPresets`, `listContent`, `listAuxContent`, `listDestinationsForPreset`,
`getFrameSettings` and the "Unknown RPC call" error.

Commands are from Barco's JSON-RPC manual and from what the Bitfocus module sends, and the
mock's handling of them is this module's own reading. Check these on a frame, in this order:

1. **`changeContent` with `{ id, Layers: [{ id, LastSrcIdx, PvwMode: 1 }] }`** puts the source
   on the preview side and leaves the layer's window alone. And with only `LastSrcIdx` on the
   program side, changes program at once.
2. **Which side is which.** The module takes the entry with `PgmMode > 0` as the program side
   of a mix pair (ids 2k, 2k+1) and the other as preview. True in the capture at rest. Not
   known: what `PgmMode`/`PvwMode` read _during_ a dissolve. A source key pressed mid-transition
   is the risky case.
3. **Arm state** is read from `Transition[0].ArmMode` of `listContent`. In the capture it
   agrees with `IsActive` on all three screens, so either could be the real one.
4. **`armUnarmDestination` then `allTrans`/`cut`**: today's keys do exactly this with a 200 ms
   wait, and it works on the show frame. The module waits for each reply as well, so the wait
   can probably come down. `settle: 0` is untried.
5. **`recallUserKey`** was never captured, and `listUserKeys` was not in the capture either.
   The module sends `ScreenDestination` and `Layer` as lists of `{ id }` (the manual), and
   falls back to plain numbers (what the Bitfocus module sends) if refused. If the frame
   accepts the wrong form and does nothing, the fallback never fires: watch the screen.
6. **Preset key lighting** waits 300 ms after a recall before noting the picture. If
   `listContent` lags a recall by more than that, the key will note the old picture and go
   dark; raise `LOOK_SETTLE_MS` in `src/frame.js`.
7. **Multi-operator**: `operatorId` / `password` are added to commands only.
8. **Transition time units** (`TransTime: 30`) are assumed to be frames, used only to time
   "put the arming back".

## Not built

- Push notifications (`subscribe`). The module polls; tally lags by up to the poll interval
  for changes made elsewhere, and is immediate after its own key presses.
- Transition time, freeze, cues, stills, MVR, test patterns, super destinations. The Bitfocus
  module has these.
