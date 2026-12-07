# AGENTS.md

Orientation for whoever picks this up cold.

## What this is

A Companion connection module, id `eventmaster-ops`, for Barco Event Master frames over
JSON-RPC (HTTP POST to port 9999). JavaScript, Node 22, `@companion-module/base` ~2.2
(Companion 5.1 or newer), no build step. It complements the Bitfocus `barco-eventmaster`
module rather than replacing it.

## Layout

```
src/rpc.js        one POST per call, one at a time, commands ahead of polls
src/frame.js      the poll that keeps state current, and every command
src/state.js      reply parsers and pure readers: layer picking, tally, preset matching
src/choices.js    dropdown choices from the state
src/actions.js    thin: options in, frame command out, errors to the log
src/feedbacks.js  all boolean, all false when not known
src/variables.js  ids use the frame's ids, not names
src/presets.js    ready-made keys built from the show
src/main.js       InstanceBase: config, status, rebuild when the show's shape changes
test/mock-frame.mjs  a stand-in frame (also `npm run mock`)
test/smoke.mjs       readers, then the whole module against the mock
```

## Hard rules

- **Never guess.** A feedback is false and a command is refused, with a sentence, when the
  module does not know. Writing to the wrong side of a mix layer changes program.
- **A mix layer is two entries** (ids 2k and 2k+1) that swap roles at each transition. Never
  hard-code a side for "Layer n"; `pickLayer` in `src/state.js` chooses, from a fresh read.
- **Base 2.x traps**: `setVariableDefinitions` takes an object keyed by id;
  `setPresetDefinitions(sections, presets)` takes two arguments; call `checkAllFeedbacks()`;
  build preset variable references from `self.label`; `isVisibleExpression` may only read a
  field with `disableAutoExpression: true`. The smoke test pins these.
- **The mock is not evidence.** Its replies are from a real frame; what it does with commands
  is our reading of the manual. Keep `docs/NOTES.md` exact about what has been run on a frame.
- **Real captures stay out of the repo.** They hold client show data.
- `src/about-field.js` is vendored from `stoatworks-backend`; edit the master there.

## Verifying

```bash
npm test
npm run package
```
