# companion-module-eventmaster-ops

A Bitfocus Companion module for Barco Event Master frames (E2, S3, EX), built around how a
show is cut: put a source straight on a layer, apply a user key, recall a preset, and cut or
transition one screen at a time, with preview and program tally on every key.

**Status: 0.1.0, not yet run against a real frame.** See [docs/NOTES.md](docs/NOTES.md) for
exactly what has been checked and what to check first.

What the keys do is in [companion/HELP.md](companion/HELP.md).

```bash
npm install
npm test          # the module against a stand-in frame
npm run mock      # a stand-in frame on 127.0.0.1:9999, for laying out keys with no frame
npm run package   # eventmaster-ops-<version>.tgz, to import into Companion
```

Needs Companion 5.1 or newer. Not affiliated with Barco.
