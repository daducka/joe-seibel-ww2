# Joe Seibel WWII Flight Log

A family archive project exploring Joe Seibel's flight records through a map, timeline, source scans, and carefully sourced historical context.

## Current repository state

- `index.html` is the initial visual mockup and contains illustrative sample content.
- `data/` is reserved for supplemental historical context.
- `src/` is the planned application source and web-asset area.

## Source scan handling

Keep original scans and archive bundles outside the public website repository. Put browser-ready derivatives under `src/assets/logbook-scans/book-01/`, `book-02/`, and `book-03/`.

The committed `src/assets/logbook-scans/manifest.json` maps stable scan asset IDs to those web paths and records the original source filenames. Preserve original filenames in the manifest; use the asset ID for the derivative filename. Do not commit source archives or unconverted originals.
