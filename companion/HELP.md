# EventMaster Ops

Operator keys for a Barco Event Master frame (E2, S3, EX). It is built for the way a show is
actually cut: pick a source for a screen, see it go green in preview, transition that screen
and no other, see it go red.

It sits alongside the Bitfocus Event Master module, not in place of it. Use that one for cues,
stills, MVR and frame settings.

> **Not yet run against a real frame.** Version 0.1.0 was written and tested against a
> stand-in frame built from a real E2's replies. Try every key in rehearsal before a show.

## Setting up

Give the connection the frame's address. Nothing needs switching on at the frame. The module
uses the frame's JSON-RPC port, 9999.

If the frame is in multi-operator mode, choose the operator or super user the keys should
act as.

## Ready-made keys

Open the **Presets** tab for the connection. The keys there are built from what the frame
has, so they carry your own screen, source and preset names, and follow a rename.

| Section               | Keys                                                                        |
| --------------------- | --------------------------------------------------------------------------- |
| Transitions           | TRANS and CUT for each screen on its own, for every screen, and for "armed" |
| Arm                   | Arm (toggle) and "only this one" per screen, amber while armed              |
| Sources › _screen_    | One key per source: put it on layer 1 of that screen, in preview            |
| Frame presets         | One key per preset on the frame: recall to preview                          |
| User keys › _screen_  | One key per user key: apply it to layer 1 of that screen                    |
| Sources › _aux_ (aux) | One key per source for that aux, and a TRANS for the aux                    |

Green means in preview, red means on program.

## Actions

**Layer: Put a source on it.** Changes the source of a layer and nothing else: its size,
position and any key stay as they are. Choose _Preview_ to line it up for the next
transition, or _Program_ to change what is live at once.

"Layer 1" means mix layer 1. A mix layer has an A and a B side that change places at every
transition, and the module works out which side to write to: the one not on program for
Preview, the one on program for Program. If it cannot tell, it does nothing and says why in
the log. The "A only" and "B only" choices write to that exact side and are for split layers.

**Layer: Apply a user key.** Applies one of the frame's user keys to a layer, on its preview
or program side, on each screen chosen.

**Preset: Recall.** To preview, or straight to program.

**Transition: These destinations only.** Arms the screens and auxes chosen, unarms every
other, waits (200 ms unless changed) and transitions or cuts. One action replaces arm,
unarm, wait, trans. Presses queue, so two keys hit together run one after the other. Tick
_Put the screens' arming back afterwards_ if the arming is also used from Toolset or a
controller.

**Transition: Whatever is armed.** A plain transition or cut.

**Arm: Destinations.** Arm, unarm, toggle, or arm these and unarm every other.

**Aux: Put a source on it.** Preview or program.

## Feedbacks

**Source: Is on a screen.** True when the source is on any layer (or a chosen layer) of the
chosen screens, in preview, on program, or either. This is read from the frame, so it is
right whoever put the source there.

**Source: Is on an aux.**

**Preset: Is what its screens show.** The frame cannot be asked which preset is up. So when
a preset is recalled from this connection, the module notes what it put on each screen, and
the key stays lit for as long as the screens still show that. It follows a transition made
from anywhere. It only knows which source is on which layer, so:

- a preset recalled from Toolset or a controller does not light its key;
- two presets with the same sources in different layouts cannot be told apart, and the one
  recalled last is the one lit;
- moving or resizing a layer by hand does not put the key out; changing its source does.

**Screen: Is armed.** The frame does not report this for an aux.

**Frame: Is answering.**

Every feedback is off when the frame is not answering.

## Variables

Names for every screen, aux, source, preset and user key; the source in preview and on
program for each layer of each screen and for each aux; whether each screen is armed; the
preset last recalled from here; and the frame's name, model and firmware. Variable ids use
the frame's own ids (`screen_0_name`), which do not change when something is renamed.

## Building a page with no frame

`npm run mock` in the module's folder starts a stand-in frame on this computer with a small
made-up show. Point a connection at `127.0.0.1` to lay out and try keys.
