# Regional campaign context

## How the website should present context

The site will show two separate historical-context levels beside a selected logbook moment:

1. **Nearby events** — discrete, dated events in the same broad geographic region as the log entry. Use the date of the event and identify the location precision (for example, Davao area or Mindanao) supported by the source.
2. **Regional Campaign** — an ongoing campaign or operation whose documented time span and geographic scope overlap the selected logbook moment. This supplies the larger operational setting, even on days when the source set has no discrete event.

Keep these separate from the “From Joe’s logbook” section. A regional event is context about what was happening nearby; it is not evidence that Joe participated in it.

## Matching and uncertainty

- Match by date range and named region first. Do not require a precise aircraft coordinate when the logbook gives only a broad location such as “Davao area.”
- Do not assign an event to a flight when the flight’s location is unknown or outside the event’s documented region.
- If the logbook’s place is uncertain, label the context as potentially relevant rather than nearby.
- Preserve an event’s original date range and geographic scope from its cited source. Do not imply day-level precision when the source describes a multi-day period.
- Show source links with every event and campaign summary. Distinguish primary/official histories from later interpretations.
- Keep editorial summaries concise and paraphrased. The citation should let a reader inspect the underlying source.

## Draft data files

- `data/regional-campaigns.json` stores longer campaigns and operations.
- `data/regional-events.json` stores dated events.
- `data/sources.json` stores the bibliography shared by both datasets.

Every event has a stable ID, date or date range, region IDs, a short title and summary, source IDs, and a note limiting what can be inferred. Campaign records include date range, geographic scope, and a similarly cautious summary.

## Provisional starting point

The pilot transcription includes tentative May 1945 references to VMSB-243, Zamboanga, SBD aircraft, and strikes in the Davao area. Treat those readings as unreviewed until the logbook review tool confirms them. The initial context draft focuses on Mindanao and the Southern Philippines because official U.S. military histories provide a useful regional chronology for May 1945. It does not claim Joe served with a particular unit or took part in any specific operation.
