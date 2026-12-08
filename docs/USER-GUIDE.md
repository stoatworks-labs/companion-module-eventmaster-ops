# Companion — EventMaster Ops user guide

This module puts a Barco Event Master frame (E2, S3, EX) on a Stream Deck, or on any other
Bitfocus Companion surface, the way a show is actually cut: pick a source for a screen, see the
key go green in preview, transition that screen and no other, see it go red.

The [README](../README.md) covers downloading it. This is how to set it up, what each key does,
and what it means when one doesn't.

> **Before you rely on this:** the module has **not yet been run against a real frame**. It was
> written during a show with the frame off limits, and tested against a stand-in frame built
> from a real E2's replies on firmware 9.2. Reading the frame is on solid ground. The commands
> follow Barco's manual and haven't been confirmed, user keys least of all. Try every key in
> rehearsal before a show does. [What to check first](#what-to-check-in-rehearsal) is below.
>
> This module was built with AI assistance, directed and reviewed by a human author. Not
> affiliated with or endorsed by Barco.

---

## Two modules, on purpose

Bitfocus's own **Barco Event Master** module covers the whole frame: cues, stills, MVR, test
patterns, frame settings. This one doesn't try to. It does the handful of things an operator
does all show long, and does them in one key press each. Run both, pointed at the same frame.

What this one adds:

- A source goes **straight onto a layer**. No preset for every source on every screen.
- **One screen transitions on its own**, as one action, instead of arm, unarm, wait, trans.
- A **user key** goes onto a layer from a key.
- A **preset key stays lit** while its preset is what the screens show.

---

## Setting it up

You need **Companion 5.1 or newer**. Nothing needs switching on at the frame.

1. **Install the module.** Download the `.tgz` from the
   [latest release](https://github.com/stoatworks-labs/companion-module-eventmaster-ops/releases/latest),
   don't unpack it, and in Companion open **Modules** and choose **Import module package**. It
   isn't in Companion's module store, so *Modules ▸ Manage* won't find it.
2. **Add a connection.** Under **Connections**, add **Barco: EventMaster Ops** and give it the
   frame's address, as Event Master Toolset shows it. The port is the frame's JSON-RPC port,
   9999, and rarely needs changing.
3. **If the frame is in multi-operator mode**, choose under *Multi-operator mode* whether the
   keys act as an operator (and which) or as the super user. Left off, a frame in that mode
   refuses every key.

The connection goes green when the frame answers. From then on the module reads the screens
twice a second, and again straight after every key press. It changes nothing on the frame
until a key is pressed.

![The connection's settings in Companion: frame address, port, how often to read the screens, and multi-operator mode](screenshots/connection.png)

---

## The ready-made keys

Open the connection's **Presets** tab. The keys there are built from what the frame has, so
they already carry your screen, source, preset and user key names, and they follow a rename on
the frame. Drag them onto a page.

![Companion's Presets tab with the module's sections open beside a page built from them](screenshots/presets.png)

*Taken against the stand-in frame the module is tested with, so the names are made up.*

| Section | What you get |
| --- | --- |
| **Transitions** | TRANS and CUT for each screen on its own, for every screen together, and for whatever is armed |
| **Arm** | For each screen: arm or unarm it, and "only this one". Amber while armed |
| **Sources › _screen_** | A key per source: put it on layer 1 of that screen, in preview |
| **Frame presets** | A key per preset on the frame: recall it to preview |
| **User keys › _screen_** | A key per user key: apply it to layer 1 of that screen |
| **Sources › _aux_ (aux)** | A key per source for that aux, and a TRANS for the aux |
| **Status** | The frame's name and firmware, green while it answers |

A typical page is one row of source keys per screen, with that screen's TRANS and CUT at the
end of the row.

![A page of keys: two rows of sources with TRANS and CUT, then presets, a user key and arm keys](screenshots/page.png)

Here PPT 1 is on program on Main with VT 1 waiting in preview, Breakout is armed, and the
*PPT 1 Main* and *VT 1 Main* preset keys show the same thing from the preset side.

Every ready-made key is an ordinary key once it's on a page. Open it to change the layer, to
send to program instead of preview, or to add a second screen.

---

## What the colours mean

- **Green**: in preview.
- **Red**: on program. Red wins when a source is on both.
- **Amber**: the screen is armed.
- **Dark**: not there, or not known. A key never lights on a guess, and every key goes dark
  when the frame stops answering.

Source tally is read from the frame, so it's right whoever put the source there: this module,
Toolset, a controller, a preset.

---

## Putting a source on a layer

**Layer: Put a source on it** changes a layer's source and nothing else. Its size, position
and any key stay as they are, so the layer needs to exist and be laid out already.

- **Preview** lines the source up for the next transition.
- **Program** changes what's live, at once, with no transition.

### "Layer 1" and its two sides

A mix layer on an Event Master is really two layers, A and B, that change places at every
transition: whichever is on program, the other is the preview side. So "put this in preview on
layer 1" means a different side each time.

Choosing **Layer 1** (or 2, 3…) lets the module handle that. It reads the screen just before
it acts and writes to the side that isn't on program for Preview, or the side that is for
Program. If it can't tell which is which, it does nothing and says why in the log. It won't
guess, because the wrong side is program.

The **Layer n-A only** and **Layer n-B only** choices write to that exact side whatever is on
program. They're for split layers, where A and B are independent.

---

## Transitioning one screen

The frame has one transition: everything that's armed. **Transition: These destinations only**
turns that into a per-screen key. It arms the screens and auxes you chose, unarms every other,
waits a moment, and transitions or cuts.

- **Wait after arming** is 200 ms unless you change it.
- Two keys pressed together run one after the other, never tangled.
- The arming is left as the key set it. Tick **Put the screens' arming back afterwards** if
  someone is also arming from Toolset or a controller and expects it left alone. The frame
  doesn't report whether an aux is armed, so auxes are always left as the key set them.

**Transition: Whatever is armed** is the plain transition or cut, for when you'd rather arm by
hand with the **Arm** keys.

---

## User keys

**Layer: Apply a user key** applies one of the frame's user keys to a layer, on each screen
you choose. Like a source, it goes to the layer's preview side or its program side.

This is the least certain part of the module: it has never been sent to a frame. Watch the screen
the first time you press one.

---

## Presets

**Preset: Recall** recalls a preset to preview, or straight to program.

The frame can't be asked which preset is up. So when you recall one from this connection, the
module notes what it put on each screen, and the key stays lit, green then red, for as long as
the screens still show that. It follows a transition made from anywhere.

It only knows which source is on which layer, which gives it three limits:

- A preset recalled from Toolset or a controller doesn't light its key.
- Two presets with the same sources in different layouts can't be told apart. The one recalled
  last is the one lit.
- Moving or resizing a layer by hand doesn't put the key out. Changing its source does.

If you'd rather have a key that's right whoever recalled the preset, use the source tally
feedback on it instead, **Source: Is on a screen**.

---

## Variables

Put these in a key's text as `$(connection:name)`, where *connection* is your connection's
label. Ids use the frame's own numbers, which don't change when something is renamed.

| Variable | What it holds |
| --- | --- |
| `screen_0_name`, `aux_0_name` | The screen's or aux's name |
| `screen_0_l1_pvw`, `screen_0_l1_pgm` | The source on layer 1 of the screen, in preview and on program |
| `screen_0_armed` | `yes` or `no` |
| `aux_0_pvw`, `aux_0_pgm` | The source on the aux |
| `source_5_name`, `preset_5_name`, `userkey_0_name` | Names from the frame |
| `last_preset_pvw`, `last_preset_pgm` | The preset last recalled from this connection |
| `frame_name`, `frame_type`, `frame_version`, `connected` | The frame itself |

---

## Building a page with no frame

The module's source includes a stand-in frame with a small made-up show: three screens, two
auxes, eight sources, five presets, three user keys. With [Node.js](https://nodejs.org) 22 and
the [source](https://github.com/stoatworks-labs/companion-module-eventmaster-ops):

```bash
npm install
npm run mock
```

Point a connection at `127.0.0.1` and lay out and press keys as if a frame were there. Dropdowns
that pick a source, preset or user key also take a typed id, for programming keys ahead of a
frame you know the numbers of.

---

## What to check in rehearsal

In this order, with nothing important on program:

1. **A source to preview.** It should land in preview on the screen you chose, at the layer's
   existing size, and program shouldn't flicker.
2. **A per-screen TRANS.** Only that screen should go, and the key should turn red.
3. **The same source key again after a transition.** This is the A/B swap: preview should
   change and program should not.
4. **A source to program.** It should change live, at once.
5. **A user key**, watching the screen.
6. **A preset key**: green on recall, red after the transition.
7. **A source key pressed during a dissolve.** Nobody knows yet what the frame reports for a
   layer's sides mid-transition. Find out here rather than in a show.

If any of these do something else, the connection's log and
[an issue](https://github.com/stoatworks-labs/companion-module-eventmaster-ops/issues) would
help a great deal.

---

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| **"Set the frame's address"** | The connection has no address yet. |
| **Connection red** | Wrong address, the frame is off or on another network, or something between is blocking port 9999. The message says which call got no reply. |
| **Connected, but no screens in the dropdowns or Presets** | The frame has no screen destinations yet. Keys appear a few seconds after they're made. |
| **No User keys sections** | The frame has no user keys, or its firmware doesn't offer the list. The log says so once. |
| **A key did nothing** | Look in the connection's log. The module says why: "layer 2 is not on program", "the frame refused", "no screen chosen". |
| **"layer n is not on program"** | A Program send to a layer that isn't live. Send to Preview and transition instead. |
| **"both sides of layer n are on program"** | A split layer with both halves live. Pick **A only** or **B only**. |
| **Every key is refused** | The frame is in multi-operator mode and the connection isn't set to act as an operator. |
| **A preset key won't light** | It was recalled from somewhere else, or its sources match what was there before. See [Presets](#presets). |
| **Tally lags a change made in Toolset** | It's read on a timer. Lower *Read the screens every* in the connection, down to 100 ms. |

---

## See also

- [README](../README.md): downloading, and building the module yourself
- [`companion/HELP.md`](../companion/HELP.md): every action, feedback and variable
- [`docs/NOTES.md`](NOTES.md): exactly what has and hasn't been run against a frame
