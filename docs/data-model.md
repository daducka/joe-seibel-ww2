# Flight log data model

## Flight entries

`src/data/flight-entries.json` holds one record per parsed flight row. `entry_id`, `book_id`, `spread_id`, and `row_number` identify the source. A spread contains two separate page scans.

- `parsed` retains the initial transcription. The *_as_written* fields capture source wording, including abbreviations and handwritten notation.
- `fields` retains the original value, reviewer value, decision state, notes, timestamps, and full decision history. `display_values` uses the reviewed value for confirmed or corrected fields, including an intentional blank. Other fields display their provisional parsed value with the corresponding review state.
- `interpreted_values` carries separate interpretation fields such as `normalized_date`. `contextual_readings` retains contextual suggestions from the review tool. A normalized or suggested reading should be distinguishable from the source wording.
- `entry_review_state` describes the status of the whole row. The field state is authoritative for an individual reading. Keep unreviewed or unresolved values visibly provisional. `open_fields`, `issues`, `source_issues`, and transcription notes preserve the basis for uncertainty and any underlying source flags.

## Scan lookup

Use the left and right entries under `source.pages` in the flight dataset or the scan records under `source` and `supporting_sources` in the location dataset. Join each `asset_id` to `images[].asset_id` in `src/assets/logbook-scans/manifest.json` and open the manifest's repository-relative `web_path`. Original filenames remain available for citations.

Each row crop uses `top` and `bottom` fractions of the height of its own full, correctly oriented image, measured down from the top. Highlight the band on that page. Keep both sides independently zoomable and show the full page when bounds are unavailable. A stable physical row reference can exist before a row has a transcription ID.

## Location evidence

`src/data/location-evidence.json` preserves the canonical evidence records. `location_as_written` carries source wording. `location_name` and coordinates give the supported normalized display location. The evidence and location role distinguish operating context, local flying, addresses, route stops, mission areas, and gaps.

`claim_type` and `confidence` describe the geographic inference. Review state describes which transcription decisions were saved. Use the flight entry's review state for current readings. Review states embedded in location row references describe the evidence export's snapshot.

Date bounds bracket the documented or inferred evidence. Treat unknown bounds as unknown, and display month or approximate dates at their stated precision. A range alone establishes neither continuous presence nor dates of arrival and departure. Route stops are recorded endpoints in source order. Display them as points or as an ordered list. An exact flight path cannot be reconstructed from those endpoints. A coordinate can represent a locality or island reference point even when the airfield is unknown.

The website computes an assessment for each flight using its source reference, named endpoints, geographic evidence, and research citations. The display bounds frame an approximate area. The airplane icon marks the center of that display area.

## Regional campaign context and citations

`src/data/regional-campaigns.json` and `src/data/regional-events.json` are separate research-draft datasets from PR #1. Campaigns describe broad time windows and regions. Events describe dated regional activity. A date or geography match alone establishes no personal connection or participation. Joe's individual activity comes from his logbook evidence.

`src/data/sources.json` is the shared registry. Campaigns and events cite its stable IDs through their `sources` arrays. Flight entries use `source.source_id` for the parent logbook and manifest asset IDs for individual pages. Location records resolve their primary logbooks through `book_id`, their individual scans through manifest asset IDs, and their place references through the retained citation URLs. The registry includes those same URLs.

## Input snapshot

The flight dataset uses the current local review database and its loaded transcription batches. The full read-only reconstruction joins 601 rows from the pilot and transcription batches with 7,694 field review decisions. Two possibly canceled or erased rows retain their source references and are labeled on the site. The location dataset uses the top-level export in Joe Artifacts, including its route coordinate follow-up. Its companion report remains with the project deliverables. The historical datasets are byte-for-byte copies of the draft PR's campaign and event files, and the original source-register records are carried into the shared registry.
