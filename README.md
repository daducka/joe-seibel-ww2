# Joe Seibel’s WWII Flight Log

A family-history website that will connect Joe’s flight-log entries to an interactive map, timeline, original source scans, and cited historical context.

## Current state

- `index.html` is an initial visual mockup with illustrative map and timeline content.
- Logbook transcription and scan review are being prepared locally. No real flight entries or source scans are published here yet.
- `data/regional-campaigns.json` and `data/regional-events.json` contain a first, sourced context-data draft based on provisional May 1945 references in the transcription pilot. They are not yet connected to the website UI.
- `data/sources.json` records the official historical sources used by that draft.
- See [Regional context data model](docs/regional-context-data.md) for how dated events and longer campaign context should be presented and matched.

## Data principles

Joe’s own logbook text, editorial interpretation, and historical context are separate data layers. Historical context is shown only with citations. Context being near a date and region does not imply that Joe or his unit took part in the described action. Unreviewed pilot transcription details remain provisional.
