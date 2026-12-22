import { assessLocation } from "./flight-location.js";
import { describeAircraft, describeFlightCharacter, flightCodeReference, resolveRepeatedReadings } from "./aviation-reference.js";

const byId = (id) => document.getElementById(id);
const root = new URL("../../", import.meta.url);
const dateFormat = new Intl.DateTimeFormat("en", {
  timeZone: "UTC", year: "numeric", month: "short", day: "numeric"
});
const monthFormat = new Intl.DateTimeFormat("en", {
  timeZone: "UTC", year: "numeric", month: "long"
});
const stateLabel = (value) => (value || "unknown").replaceAll("_", " ");
const isoDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || "") && Number.isFinite(Date.parse(value)) ? value : null;
const displayDate = (value, formatter = dateFormat) => isoDate(value) ? formatter.format(new Date(value)) : "Date unknown";

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(text, handler, className) {
  const control = node("button", text, className);
  control.type = "button";
  control.addEventListener("click", handler);
  return control;
}

function link(text, url) {
  const anchor = node("a", text);
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

async function load(path, fallback) {
  try {
    const response = await fetch(new URL(path, root));
    if (!response.ok) throw new Error(String(response.status));
    return await response.json();
  } catch (error) {
    loadWarnings.push(path.split("/").at(-1));
    console.warn("Unable to load archive data", path, error);
    return fallback;
  }
}

function section(title, className = "") {
  const wrapper = node("section", null, `detail-section ${className}`);
  wrapper.append(node("h3", title));
  return wrapper;
}

function evidenceDate(record) {
  const { date_start: start, date_end: end, date_precision: precision } = record;
  if (precision === "month" && start?.slice(0, 7) === end?.slice(0, 7)) {
    return displayDate(start, monthFormat);
  }
  if (start === end) return displayDate(start);
  return `${displayDate(start)} – ${displayDate(end)}`;
}

function entryDate(entry) {
  return isoDate(entry.interpreted_values?.normalized_date);
}

const roleLabels = {
  operating_context: "Operating context",
  flight_route: "Recorded route stops",
  mission_area: "Mission area",
  local_flying: "Local flying",
  address: "Address",
  unnamed_field: "Unnamed field",
  gap: "Logbook gap"
};

function aircraftDetail(entry) {
  const values = entry.display_values || {};
  const literal = values.machine_type_as_written || values.aircraft_make_model_as_written;
  if (!literal) return null;
  const readings = displayReadings.get(entry.entry_id);
  const designation = entry.contextual_readings?.machine_type_as_written?.value
    || readings?.machine_type_as_written || readings?.aircraft_make_model_as_written || literal;
  const reference = describeAircraft(designation);
  if (entry.open_fields?.some(field => field === "machine_type_as_written" || field === "aircraft_make_model_as_written")) return literal;
  if (!reference) return designation;
  const content = node("span");
  content.append(reference.related ? reference.name : link(reference.name, reference.url), ` (${designation})`);
  if (reference.related) content.append(" · ",link("Related aircraft",reference.url));
  return content;
}

function flightCharacterDetail(entry) {
  const literal = entry.display_values?.flight_character_as_written;
  if (!literal) return null;
  const code = displayReadings.get(entry.entry_id)?.flight_character_as_written || literal;
  const description = describeFlightCharacter(code);
  if (entry.open_fields?.includes("flight_character_as_written")) return literal;
  if (!description) return code;
  const content = node("span");
  content.append(link(description.label, flightCodeReference), ` (${code})`);
  if (description.likely) content.append(" · likely");
  return content;
}

function flightSection(entry) {
  const wrapper = section("Flight details");
  const written = { ...entry.display_values, ...displayReadings.get(entry.entry_id) };
  const location = entry.location_assessment;
  const locationLine = node("span", null, "flight-location-line");
  locationLine.append(node("span", location.name),
    node("small", location.confidence + " confidence", "muted"),
    button("Details", () => showLocationDetails(entry), "location-details-button"));
  locationLine.lastElementChild.setAttribute("aria-label", "Location details");
  const fields = [
    ["Location", locationLine],
    ["Aircraft", aircraftDetail(entry)],
    ["Aircraft number", written.machine_number_as_written || written.certificate_number_as_written],
    ["Pilot", written.pilot_as_written],
    ["Passengers", written.passengers_as_written],
    ["From", written.flight_from_as_written],
    ["To", written.flight_to_as_written],
    ["Duration", written.duration_as_written],
    ["Flight character", flightCharacterDetail(entry)],
    ["Remarks", written.remarks_as_written]
  ];
  const values = node("dl", null, "details-list");
  for (const [label, value] of fields) {
    if (value == null || value === "") continue;
    const description = node("dd");
    description.append(value);
    values.append(node("dt", label), description);
  }
  wrapper.append(values);
  const open = new Set([...(entry.open_fields || []), ...Object.keys(entry.fields || {})
    .filter(field => entry.fields[field].state === "unresolved")]);
  const notes = (entry.issues || []).filter((issue) => open.has(issue.field)).map((issue) => issue.message);
  if (notes.length) {
    const details = node("details");
    details.append(node("summary", "Uncertain readings"));
    for (const note of new Set(notes)) details.append(node("p", note));
    wrapper.append(details);
  }
  return wrapper;
}

function linkedEvidence(entry) {
  const day = entryDate(entry);
  return evidence.filter(record => {
    if (record.book_id !== entry.book_id || record.location_role === "gap") return false;
    if (record.related_entry_ids?.includes(entry.entry_id)) return true;
    if (!day || !record.date_start || !record.date_end || day < record.date_start || day > record.date_end) return false;
    return [record.source, ...(record.supporting_sources || [])].some(reference =>
      reference.spread_id === entry.spread_id && reference.row_references?.some(row =>
        row.entry_id ? row.entry_id === entry.entry_id : row.row_number === entry.row_number));
  });
}

function showLocationDetails(entry) {
  const assessment = entry.location_assessment;
  const dialog = byId("location-dialog");
  byId("location-title").textContent = assessment.name;
  const body = byId("location-detail-content");
  body.replaceChildren(node("p", assessment.basis + " · " + assessment.confidence + " confidence", "muted"),
    node("p", assessment.explanation),
    button("View this flight’s logbook row", () => {
      dialog.close();
      showEntryScans(entry);
    }));
  for (const id of assessment.related_rows || []) {
    const related = entries.find(item => item.entry_id === id);
    if (related) body.append(button("View " + displayDate(entryDate(related)) + " logbook row", () => {
      dialog.close();
      showEntryScans(related);
    }));
  }
  for (const record of evidence.filter(item => assessment.evidence_ids.includes(item.id))) {
    const references = scanGroups(record);
    if (!references.length) continue;
    const group = node("details");
    group.append(node("summary", "Logbook evidence · " + evidenceDate(record)));
    if (record.uncertainty_notes) group.append(node("p", record.uncertainty_notes));
    for (const source of references) {
      group.append(button("View " + (source.spread_id || source.book_id), () => {
        dialog.close();
        showEvidenceScans(source);
      }));
    }
    body.append(group);
  }
  const citations = new Map(assessment.citations.map(citation => [citation.url, citation.title]));
  for (const stop of assessment.stops) {
    if (stop.coordinate_source) citations.set(stop.coordinate_source,
      stop.coordinate_reference || (stop.location_name + " coordinate reference"));
  }
  for (const [url, title] of citations) {
    const line = node("p");
    line.append(link(title, url));
    body.append(line);
  }
  dialog.showModal();
}

function scanGroups(record) {
  return [record.source, ...(record.supporting_sources || [])].filter((source) => source?.scans?.length);
}

function evidenceSection(records) {
  const wrapper = section("Location evidence");
  for (const record of records) {
    const card = node("article", null, "evidence-card");
    card.id = `evidence-${record.id}`;
    card.tabIndex = -1;
    card.append(
      node("span", stateLabel(record.claim_type), `badge ${record.claim_type}`),
      node("h4", record.location_name || roleLabels[record.location_role] || "Location unknown"),
      node("small", `${roleLabels[record.location_role] || "Location evidence"} · ${stateLabel(record.evidence_type)} · ${record.confidence} confidence`),
      node("p", record.evidence_summary)
    );
    if (record.location_as_written) card.append(node("p", `Source wording: ${record.location_as_written}`));
    if (record.route_stops?.length) {
      const ordered = node("ol");
      for (const stop of record.route_stops) {
        const label = stop.location_name || stop.location_as_written;
        const item = node("li", label);
        if (stop.location_name && stop.location_as_written !== label) item.append(node("small", ` · written “${stop.location_as_written}”`));
        if (stop.coordinate_source) item.append(" · ", link(stop.coordinate_reference || "Coordinate reference", stop.coordinate_source));
        else item.append(node("small", " · no map point"));
        ordered.append(item);
      }
      card.append(ordered);
    } else if (record.coordinate_source) {
      card.append(link("Coordinate reference", record.coordinate_source));
    }
    if (record.uncertainty_notes) card.append(node("p", record.uncertainty_notes, "muted"));
    const groups = scanGroups(record);
    const scans = node("details");
    scans.append(node("summary", "Evidence scans and references"),
      node("p", `Evidence dates: ${evidenceDate(record)}.`, "muted"));
    for (const source of groups) {
      const name = source.spread_id || source.scans.map((scan) => scan.asset_id).join(" / ");
      const filenames = source.scans.map((scan) => scan.filename).join(" / ");
      scans.append(button(`View ${name}`, () => showEvidenceScans(source)), node("p", filenames, "muted"));
    }
    for (const url of record.normalization_sources || []) {
      if (url !== record.coordinate_source) {
        const citation = node("p");
        citation.append(link(referenceName(url), url));
        scans.append(citation);
      }
    }
    card.append(scans);
    wrapper.append(card);
  }
  return wrapper;
}

function referenceName(url) {
  return [...sources.values()].find((source) => source.url === url)?.title || new URL(url).hostname;
}

function regionIds(records) {
  const known = new Set();
  const southernStops = /\b(zamboanga|moret|mindanao|sulu|jolo|sanga[- ]sanga|malabang|davao)\b/i;
  for (const record of records) {
    if (record.claim_type === "unknown" || record.location_role === "gap") continue;
    for (const place of [record.location_name, ...(record.route_stops || []).map((s) => s.location_name)]) {
      if (!place) continue;
      if (southernStops.test(place)) known.add("southern-philippines");
      for (const region of ["mindanao", "zamboanga", "davao"]) {
        if (new RegExp(`\\b${region}\\b`, "i").test(place)) known.add(region);
      }
    }
  }
  return known;
}

function contextSection(moment, records) {
  const wrapper = section("Regional context", "context");
  // Historical context requires an observed day and a matching named region.
  const day = moment.entry || moment.evidence?.date_precision === "day" ? moment.date : null;
  const regions = regionIds(records);
  const regionMatch = (record) => record.region_ids?.some((region) => regions.has(region));
  const matches = day ? [
    ...campaigns.filter((r) => r.start_date <= day && day <= r.end_date && regionMatch(r)),
    ...events.filter((r) => r.date === day && regionMatch(r))
  ] : [];
  const displayed = moment.regionalEvent ? [moment.regionalEvent] : matches;
  if (!displayed.length) return null;
  for (const record of displayed) {
    const card = node("article", null, "context-card");
    card.append(
      node("small", record.date ? `Regional event · ${displayDate(record.date)}` : `Regional Campaign · ${displayDate(record.start_date)} – ${displayDate(record.end_date)}`),
      node("h4", record.title || record.name),
      node("p", record.summary),
      node("p", record.relationship_to_joe, "muted")
    );
    const citations = node("ul");
    for (const id of record.sources || []) {
      const source = sources.get(id);
      const item = node("li");
      item.append(source?.url ? link(source.title || id, source.url) : node("span", `Citation unavailable (${id})`));
      citations.append(item);
    }
    card.append(citations);
    wrapper.append(card);
  }
  return wrapper;
}

const modal = byId("source-dialog");
const scanPages = byId("scan-pages");
let scanZoom = 1;

function setScanZoom(value) {
  scanZoom = Math.min(4, Math.max(1, value));
  scanPages.style.setProperty("--scan-width", `${100 * scanZoom}%`);
  byId("scan-zoom-out").disabled = scanZoom === 1;
  byId("scan-zoom-in").disabled = scanZoom === 4;
}

function scanFigure(page) {
  const figure = node("figure", null, "scan-page");
  const asset = manifest.get(page.asset_id);
  const caption = node("figcaption");
  caption.append(
    node("strong", page.label),
    node("span", page.source_filename || asset?.source_filename || page.asset_id || "Filename unavailable")
  );
  const unavailable = node("p", "Scan unavailable.", "unavailable");
  figure.append(caption, unavailable);
  if (!asset?.web_path) return figure;

  const frame = node("div", null, "scan-frame");
  const img = node("img");
  img.alt = `${page.label} scan, ${asset.source_filename}`;
  img.width = asset.width;
  img.height = asset.height;
  unavailable.hidden = true;
  frame.hidden = true;
  const url = new URL(asset.web_path, root);
  const full = link("Open full size", url);
  full.hidden = true;
  caption.append(full);
  img.addEventListener("load", () => {
    frame.hidden = false;
    full.hidden = false;
  });
  img.addEventListener("error", () => {
    frame.hidden = true;
    unavailable.hidden = false;
    full.hidden = true;
  });
  frame.append(img);
  const region = page.row_region;
  if (region && region.top >= 0 && region.bottom <= 1 && region.top < region.bottom) {
    const highlight = node("div", null, "row-highlight");
    highlight.setAttribute("aria-hidden", "true");
    highlight.style.top = `${region.top * 100}%`;
    highlight.style.height = `${(region.bottom - region.top) * 100}%`;
    frame.append(highlight);
  }
  figure.append(frame);
  img.src = url;
  return figure;
}

function showScans(title, pages) {
  byId("source-title").textContent = title;
  scanPages.replaceChildren(...pages.map(scanFigure));
  scanPages.style.setProperty("--scan-columns", Math.min(2, pages.length));
  setScanZoom(1);
  modal.showModal();
  modal.querySelector(".scan-scroll").scrollTo(0, 0);
}

function showEntryScans(entry) {
  const pages = ["left", "right"].map((side) => ({
    ...entry.source?.pages?.[side],
    label: side === "left" ? "Left page" : "Right page",
    source_filename: entry.source?.pages?.[side]?.source_filename || entry[`${side}_image`]
  }));
  showScans(`${entry.spread_id} · Row ${entry.row_number}`, pages);
}

function showEvidenceScans(source) {
  const single = source.row_references?.length === 1 ? source.row_references[0] : null;
  showScans(source.spread_id || source.book_id, source.scans.map((scan) => ({
    ...scan,
    label: scan.side ? `${scan.side === "left" ? "Left" : "Right"} page` : "Source page",
    source_filename: scan.filename,
    row_region: single?.source_region?.[scan.side]
  })));
}

const map = byId("map");
const markerLayer = byId("map-markers");
let pins = [];
let mapArea = null;
let mapEntry = null;
let mapZoom = 1;
let mapFitSpan = 180;
const worldSpan = aspect => Math.max(375 / aspect, 190);
let panX = 0;
let panY = 0;

function pointList(records) {
  const positions = new Map();
  for (const record of records) {
    if (record.claim_type === "unknown") continue;
    const stops = record.route_stops || [record];
    for (const [index, stop] of stops.entries()) {
      if (!Number.isFinite(stop.latitude) || !Number.isFinite(stop.longitude)) continue;
      const key = `${stop.latitude},${stop.longitude}`;
      const name = stop.location_name || stop.location_as_written;
      const pin = positions.get(key) || { lat: stop.latitude, lon: stop.longitude, labels: [], order: [], record };
      if (record.claim_type === "documented") pin.record = record;
      if (!pin.labels.includes(name)) pin.labels.push(name);
      if (record.route_stops) pin.order.push(index + 1);
      positions.set(key, pin);
    }
  }
  return [...positions.values()];
}

function redrawMap() {
  const { clientWidth: width, clientHeight: height } = map;
  if (!width || !height) return;
  const aspect = width / height;
  const xs = pins.map((pin) => pin.lon);
  const ys = pins.map((pin) => -pin.lat);
  if (mapArea) {
    const [west, south, east, north] = mapArea.bounds;
    xs.push(west, east);
    ys.push(-north, -south);
  }
  const lowX = xs.length ? Math.min(...xs) : -180;
  const highX = xs.length ? Math.max(...xs) : 180;
  const lowY = ys.length ? Math.min(...ys) : -85;
  const highY = ys.length ? Math.max(...ys) : 85;
  mapFitSpan = xs.length
    ? Math.max((highX - lowX) * 1.45 / aspect, (highY - lowY) * 1.75, mapArea ? 0.8 : 4)
    : worldSpan(aspect);
  const span = mapFitSpan / mapZoom;
  const mapWidth = span * aspect;
  const left = (lowX + highX - mapWidth) / 2 + panX;
  const top = (lowY + highY - span) / 2 + panY;
  map.setAttribute("viewBox", `${left} ${top} ${mapWidth} ${span}`);
  markerLayer.replaceChildren();
  const outline = byId("flight-map-area");
  const legs = byId("flight-map-legs");
  legs.replaceChildren();
  const stops = mapArea?.stops || [];
  const candidates = mapArea?.candidates || [];
  const isHop = stops.length > 1 && (stops.every(stop => Number.isFinite(stop.longitude)) || candidates.length);
  outline.setAttribute("visibility", mapArea && !isHop ? "visible" : "hidden");
  function drawLeg(from, to, uncertainty) {
    const line = document.createElementNS(map.namespaceURI, "line");
    for (const [key, value] of Object.entries({
      x1: from.longitude, y1: -from.latitude, x2: to.longitude, y2: -to.latitude
    })) line.setAttribute(key, value);
    line.setAttribute("class", uncertainty ? "flight-hop candidate-hop" : "flight-hop");
    legs.append(line);
  }
  if (isHop) {
    if (candidates.length) {
      for (const from of candidates) drawLeg(from, stops.at(-1), true);
    } else {
      for (let i = 1; i < stops.length; i++) drawLeg(stops[i - 1], stops[i], false);
    }
  }
  if (mapArea) {
    const [west, south, east, north] = mapArea.bounds;
    outline.setAttribute("x", west);
    outline.setAttribute("y", -north);
    outline.setAttribute("width", east - west);
    outline.setAttribute("height", north - south);
    const pair = isHop && !candidates.length ? stops.slice(0, 2) : [];
    const longitude = pair.length ? (pair[0].longitude + pair[1].longitude) / 2 : (west + east) / 2;
    const latitude = pair.length ? (pair[0].latitude + pair[1].latitude) / 2 : (south + north) / 2;
    const x = (longitude - left) / mapWidth;
    const y = (-latitude - top) / span;
    if (x >= 0 && y >= 0 && x <= 1 && y <= 1) {
      const aircraft = button("✈", () => {
        showLocationDetails(mapEntry);
      }, "map-pin flight-aircraft");
      aircraft.setAttribute("aria-label", "Center of " + mapArea.name + ", " + mapArea.confidence + " confidence");
      aircraft.style.left = x * 100 + "%";
      aircraft.style.top = y * 100 + "%";
      markerLayer.append(aircraft);
    }
  }
  const candidatePins = candidates.map(stop => ({
    lat: stop.latitude, lon: stop.longitude, labels: [stop.location_name + "?"], order: [],
    record: { claim_type: "likely" }
  }));
  for (const pin of [...pins, ...candidatePins]) {
    const x = (pin.lon - left) / mapWidth;
    const y = (-pin.lat - top) / span;
    if (x < 0 || y < 0 || x > 1 || y > 1) continue;
    const name = pin.labels.join(" / ");
    const order = [...new Set(pin.order)].join("·");
    const endpoint = mapEntry && order ? (order === "1" ? "A" : order === String(stops.length) ? "B" : order) : order;
    const control = button(endpoint || (candidatePins.includes(pin) ? "?" : "•"), () => {
      if (mapEntry) {
        showLocationDetails(mapEntry);
        return;
      }
      togglePanel(true);
      byId(`evidence-${pin.record.id}`)?.focus();
      byId(`evidence-${pin.record.id}`)?.scrollIntoView({ block: "nearest" });
    }, `map-pin ${pin.record.claim_type}${isHop ? " hop-stop" : ""}`);
    control.setAttribute("aria-label", `${name}, ${pin.record.claim_type}${order ? `, route stop ${order}` : ""}`);
    control.style.left = `${x * 100}%`;
    control.style.top = `${y * 100}%`;
    control.append(node("span", name, "pin-label"));
    markerLayer.append(control);
  }
}

function zoomLimits() {
  const aspect = map.clientWidth / map.clientHeight || 1;
  return [mapFitSpan / worldSpan(aspect), mapFitSpan / 0.08];
}

function setMapZoom(value, anchorX = 0.5, anchorY = 0.5) {
  const [min, max] = zoomLimits();
  const zoom = Math.max(min, Math.min(max, value));
  const { width, height } = map.viewBox.baseVal;
  const delta = 1 - mapZoom / zoom;
  panX += (anchorX - 0.5) * width * delta;
  panY += (anchorY - 0.5) * height * delta;
  mapZoom = zoom;
  if (mapZoom === min) {
    redrawMap();
    const view = map.viewBox.baseVal;
    panX -= view.x + view.width / 2;
    panY -= view.y + view.height / 2;
  }
  byId("map-in").disabled = mapZoom >= max;
  byId("map-out").disabled = mapZoom <= min;
  redrawMap();
}

function fitMap() {
  panX = panY = 0;
  mapZoom = 1;
  redrawMap();
  setMapZoom(1);
}

function showWorld() {
  panX = panY = 0;
  setMapZoom(zoomLimits()[0]);
}

const pointers = new Map();
const pointerPosition = event => ({ x: event.clientX, y: event.clientY });
map.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || pointers.size === 2) return;
  pointers.set(event.pointerId, pointerPosition(event));
  map.setPointerCapture(event.pointerId);
  map.classList.add("dragging");
});
map.addEventListener("pointermove", (event) => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const current = pointerPosition(event);
  const rect = map.getBoundingClientRect();
  pointers.set(event.pointerId, current);
  if (pointers.size === 2) {
    const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
    const before = Math.hypot(previous.x - other.x, previous.y - other.y);
    const after = Math.hypot(current.x - other.x, current.y - other.y);
    if (before > 0 && after > 0) setMapZoom(mapZoom * after / before,
      ((current.x + other.x) / 2 - rect.left) / rect.width,
      ((current.y + other.y) / 2 - rect.top) / rect.height);
  }
  const movementScale = pointers.size === 2 ? 0.5 : 1;
  panX -= movementScale * (current.x - previous.x) * map.viewBox.baseVal.width / rect.width;
  panY -= movementScale * (current.y - previous.y) * map.viewBox.baseVal.height / rect.height;
  redrawMap();
});
map.addEventListener("lostpointercapture", (event) => {
  pointers.delete(event.pointerId);
  if (!pointers.size) map.classList.remove("dragging");
});
map.parentElement.addEventListener("wheel", (event) => {
  if (event.target.closest("button, a")) return;
  event.preventDefault();
  const rect = map.getBoundingClientRect();
  setMapZoom(mapZoom * (event.deltaY < 0 ? 1.18 : 1 / 1.18),
    (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
}, { passive: false });
map.addEventListener("dblclick", (event) => {
  const rect = map.getBoundingClientRect();
  setMapZoom(mapZoom * 1.5, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
});
map.addEventListener("keydown", (event) => {
  const { width, height } = map.viewBox.baseVal;
  switch (event.key) {
    case "ArrowLeft": panX -= width / 10; break;
    case "ArrowRight": panX += width / 10; break;
    case "ArrowUp": panY -= height / 10; break;
    case "ArrowDown": panY += height / 10; break;
    case "+": case "=": setMapZoom(mapZoom * 1.5); break;
    case "-": setMapZoom(mapZoom / 1.5); break;
    default: return;
  }
  event.preventDefault();
  redrawMap();
});

function togglePanel(open) {
  byId("moment-panel").hidden = !open;
  byId("panel-open").hidden = open;
  byId("panel-open").setAttribute("aria-expanded", String(open));
  byId("panel-close").setAttribute("aria-expanded", String(open));
}

const slider = byId("timeline");
const DAY = 86400000;
const dayNumber = (date) => Date.parse(date) / DAY;
const dayString = (day) => new Date(day * DAY).toISOString().slice(0, 10);
let activeIndex = -1;
let selectedDay = null;

function render(index, day = null, location = null) {
  const moment = location ? { evidence: location } : moments[index] || { date: day };
  const { entry, regionalEvent } = moment;
  const records = entry ? linkedEvidence(entry) : moment.evidence ? [moment.evidence] : [];
  const title = location ? evidenceTitle(location) : entry?.date_note && !moment.date ? "May 1944 · day uncertain" : displayDate(moment.date);
  const head = node("header", null, "detail-head");
  const identity = entry ? "Flight entry" : regionalEvent ? "Regional event" : moment.evidence ? "Location evidence" : "Archive calendar";
  head.append(node("p", identity, "kicker"));
  const heading = node("h2", title);
  heading.id = "moment-title";
  head.append(heading);
  const primary = moment.evidence && scanGroups(moment.evidence)[0];
  const sourceButton = button("View source", () => {
    if (entry) showEntryScans(entry);
    else if (primary) showEvidenceScans(primary);
  });
  sourceButton.disabled = !entry && !primary;
  if (entry || moment.evidence) head.append(sourceButton);
  if (entry && entry.entry_review_state !== "fully_reviewed") {
    head.append(node("p", entry.entry_review_state === "unreviewed"
      ? "This transcription has not been reviewed." : "Some readings are provisional.", "muted"));
  }
  const panel = byId("moment-content");
  panel.replaceChildren(head);
  if (moment.evidence) panel.append(evidenceSection(records));
  if (entry) {
    if (entry.flight_record_status === "possibly_canceled") {
      panel.append(node("p", "The logbook row appears canceled or erased.", "muted"));
    }
    panel.append(flightSection(entry));
  }
  if (index < 0 && !location) panel.append(node("p", "No flight or regional event has been indexed for this date.", "muted"));
  const context = contextSection(moment, records);
  if (context) panel.append(context);
  panel.scrollTop = 0;
  mapEntry = entry || null;
  mapArea = entry?.location_assessment || null;
  pins = pointList(mapArea
    ? [{ claim_type: mapArea.confidence === "low" ? "likely" : "documented", route_stops: mapArea.stops }]
    : records);
  const status = byId("map-status");
  const hasMissingStops = mapArea?.unresolvedStops || (!entry && records.some((r) => r.route_stops?.some((s) => s.latitude == null)));
  status.textContent = mapArea
    ? mapArea.candidates?.length ? "Possible Columbus departures → recorded St. Louis arrival."
      : mapArea.stops.length > 1 && !hasMissingStops ? "A → B connects the recorded endpoints."
      : hasMissingStops ? "A recorded stop still needs a verified map location." : ""
    : pins.length
    ? (hasMissingStops ? "Some recorded stops have no map point." : "")
    : (records.some((r) => r.claim_type === "unknown") || !records.length
      ? "No map point for this moment."
      : "Location evidence is available without a map point.");
  status.hidden = !status.textContent;
  fitMap();
  byId("event-select").value = regionalEvent ? String(index) : "";
  byId("evidence-select").value = location?.id || "";
  if (location) {
    byId("timeline-position").textContent = "Browsing location evidence";
    return;
  }
  activeIndex = index;
  selectedDay = moment.date;
  if (moment.date) slider.value = dayNumber(moment.date) - firstDay;
  slider.setAttribute("aria-valuetext", title);
  byId("timeline-date").textContent = title;
  const onDay = days.get(moment.date) || [];
  byId("timeline-position").textContent = onDay.length > 1
    ? `${onDay.indexOf(index) + 1} / ${onDay.length} on this date · ${identity}`
    : identity;
  byId("prev").disabled = adjacent(-1) < 0;
  byId("next").disabled = adjacent(1) < 0;
}

function adjacent(direction) {
  if (activeIndex >= 0) {
    const index = activeIndex + direction;
    return index >= 0 && index < moments.length ? index : -1;
  }
  if (direction > 0) return moments.findIndex((moment) => !moment.date || moment.date > selectedDay);
  return moments.findLastIndex((moment) => moment.date && moment.date < selectedDay);
}

const loadWarnings = [];
const [flights, locations, researchData, imageManifest, campaigns, events, citations] = await Promise.all([
  load("src/data/flight-entries.json", { entries: [] }),
  load("src/data/location-evidence.json", { records: [] }),
  load("src/data/location-research.json", { records: [] }),
  load("src/assets/logbook-scans/manifest.json", { images: [] }),
  load("src/data/regional-campaigns.json", []),
  load("src/data/regional-events.json", []),
  load("src/data/sources.json", [])
]);
const evidence = locations.records || [];
const locationResearch = new Map();
for (const finding of researchData.records || []) {
  for (const id of finding.entry_ids) {
    if (!locationResearch.has(id)) locationResearch.set(id, []);
    locationResearch.get(id).push(finding);
  }
}
const manifest = new Map((imageManifest.images || []).map((asset) => [asset.asset_id, asset]));
const sources = new Map(citations.map((source) => [source.id, source]));
const entries = flights.entries || [];
const displayReadings = resolveRepeatedReadings(entries);
for (const entry of entries) {
  entry.location_assessment = assessLocation(entry, entryDate(entry), linkedEvidence(entry), evidence,
    locationResearch.get(entry.entry_id) || [], { ...entry.display_values, ...displayReadings.get(entry.entry_id) });
}
const moments = [
  ...entries.map((entry) => ({ entry, date: entryDate(entry), identity: entry.entry_id })),
  ...events.map((regionalEvent) => ({ regionalEvent, date: isoDate(regionalEvent.date), identity: regionalEvent.id }))
].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.identity.localeCompare(b.identity, "en", { numeric: true }));

const days = new Map();
for (const [index, moment] of moments.entries()) {
  if (!moment.date) continue;
  if (!days.has(moment.date)) days.set(moment.date, []);
  days.get(moment.date).push(index);
}
const first = days.keys().next().value;
const last = [...days.keys()].at(-1);
const firstDay = first ? dayNumber(first) : 0;
const spanDays = last ? dayNumber(last) - firstDay : 0;
const marks = byId("timeline-events");
for (const [day, indices] of days) {
  const position = `${spanDays ? (dayNumber(day) - firstDay) / spanDays * 100 : 0}%`;
  if (indices.some((index) => !moments[index].regionalEvent)) {
    const tick = node("span", null, "date-mark");
    tick.style.left = position;
    tick.setAttribute("aria-hidden", "true");
    marks.append(tick);
  }
  const eventIndices = indices.filter((index) => moments[index].regionalEvent);
  if (!eventIndices.length) continue;
  const label = eventIndices.map((index) => moments[index].regionalEvent.title).join("; ");
  const marker = button("◆", () => {
    const current = eventIndices.indexOf(activeIndex);
    render(eventIndices[(current + 1) % eventIndices.length]);
  }, "regional-mark");
  marker.title = `${displayDate(day)} · ${label}`;
  marker.setAttribute("aria-label", marker.title);
  marker.style.left = position;
  marks.append(marker);
}

const eventSelect = byId("event-select");
for (const [index, moment] of moments.entries()) {
  if (!moment.regionalEvent) continue;
  const option = node("option", `${displayDate(moment.date)} · ${moment.regionalEvent.title}`);
  option.value = index;
  eventSelect.append(option);
}
byId("event-picker").hidden = eventSelect.options.length <= 1;
eventSelect.onchange = () => {
  if (eventSelect.value !== "") render(Number(eventSelect.value));
};

function evidenceTitle(record) {
  return record.location_name || roleLabels[record.location_role] || "Location evidence";
}

const evidenceSelect = byId("evidence-select");
for (const record of evidence) {
  const label = `${evidenceTitle(record)} · ${record.book_id} · ${record.source.spread_id || "page evidence"}`;
  const option = node("option", label);
  option.value = record.id;
  evidenceSelect.append(option);
}
evidenceSelect.hidden = !evidence.length;
evidenceSelect.onchange = () => {
  const record = evidence.find((item) => item.id === evidenceSelect.value);
  if (record) togglePanel(true);
  render(activeIndex, selectedDay, record);
};

const notice = byId("data-status");
notice.hidden = moments.length > 0 && !loadWarnings.length;
notice.textContent = [
  loadWarnings.length ? `Unavailable data: ${loadWarnings.join(", ")}.` : "",
  !moments.length ? "No logbook moments could be loaded." : ""
].filter(Boolean).join(" ");

byId("scan-zoom-in").onclick = () => setScanZoom(scanZoom * 1.5);
byId("scan-zoom-out").onclick = () => setScanZoom(scanZoom / 1.5);
byId("map-in").onclick = () => setMapZoom(mapZoom * 1.5);
byId("map-out").onclick = () => setMapZoom(mapZoom / 1.5);
byId("map-reset").onclick = fitMap;
byId("map-world").onclick = showWorld;
byId("panel-close").onclick = () => {
  togglePanel(false);
  byId("panel-open").focus();
};
byId("panel-open").onclick = () => {
  togglePanel(true);
  byId("panel-close").focus();
};
new ResizeObserver(redrawMap).observe(map);
if (moments.length) {
  slider.disabled = !spanDays;
  slider.max = spanDays;
  slider.oninput = () => {
    const day = dayString(firstDay + Number(slider.value));
    render(days.get(day)?.[0] ?? -1, day);
  };
  byId("prev").onclick = () => render(adjacent(-1));
  byId("next").onclick = () => render(adjacent(1));
  if (first && last) {
    byId("start-date").textContent = displayDate(first, monthFormat);
    byId("end-date").textContent = displayDate(last, monthFormat);
    byId("archive-range").textContent = `${first.slice(0, 4)}–${last.slice(0, 4)}`;
    byId("archive-range").hidden = false;
  }
  const requested = new URLSearchParams(window.location.search);
  const entryIndex = moments.findIndex(moment => moment.entry?.entry_id === requested.get("entry"));
  render(entryIndex >= 0 ? entryIndex : 0);
  if (entryIndex >= 0 && requested.get("source") === "1") showEntryScans(moments[entryIndex].entry);
}
