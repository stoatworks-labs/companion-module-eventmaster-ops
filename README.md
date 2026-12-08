# companion-module-eventmaster-ops

A Bitfocus Companion module for Barco Event Master frames (E2, S3, EX), built around how a
show is cut: put a source straight on a layer, apply a user key, recall a preset, and cut or
transition one screen at a time, with preview and program tally on every key.

**Status: 0.1.1, not yet run against a real frame.** It was written and tested against a
stand-in frame built from a real E2's replies. Try every key in rehearsal before a show.
[docs/NOTES.md](docs/NOTES.md) says exactly what has been checked and what to check first.

<!-- downloads:start -->

## Download

**[v0.1.0](https://github.com/stoatworks-labs/companion-module-eventmaster-ops/releases/tag/v0.1.0)**

This release contains:

- [`companion-module-eventmaster-ops-pkg.tgz`](https://github.com/stoatworks-labs/companion-module-eventmaster-ops/releases/latest/download/companion-module-eventmaster-ops-pkg.tgz) — npm package, 16 KB
- [`eventmaster-ops-0.1.0.tgz`](https://github.com/stoatworks-labs/companion-module-eventmaster-ops/releases/download/v0.1.0/eventmaster-ops-0.1.0.tgz) — npm package, 16 KB

All builds, checksums and release notes: [github.com/stoatworks-labs/companion-module-eventmaster-ops/releases](https://github.com/stoatworks-labs/companion-module-eventmaster-ops/releases).

<!-- downloads:end -->

## Install

It isn't in Companion's module store. Download the package above and, in Companion 5.1 or
newer, use **Modules ▸ Import module package**. Then add an **EventMaster Ops** connection
and give it the frame's address.

It sits alongside the Bitfocus Event Master module rather than replacing it: use that one for
cues, stills, MVR and frame settings.

## Using it

The [user guide](docs/USER-GUIDE.md) ([PDF](docs/USER-GUIDE.pdf)) covers setting up, the
ready-made keys, what the colours mean and what to check in rehearsal. It is also on the
[project page](https://stoatworks-labs.com/software/companion-eventmaster-ops/guide/).

Every action, feedback and variable is in [companion/HELP.md](companion/HELP.md), which
Companion also shows as the connection's help.

## Develop

```bash
npm install
npm test          # the module against a stand-in frame
npm run mock      # a stand-in frame on 127.0.0.1:9999, for laying out keys with no frame
npm run package   # eventmaster-ops-<version>.tgz, to import into Companion
```

Not affiliated with Barco.

<!-- attributions:start -->
This project is built on other people's work — see [ATTRIBUTIONS.md](ATTRIBUTIONS.md).
<!-- attributions:end -->

## Licence

MIT. See [LICENSE](LICENSE).
