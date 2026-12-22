// Approximate display extents in west, south, east, north order.
const areas = {
  "Contiguous United States": [-125, 24, -66, 50],
  "Southeastern United States": [-91, 28, -75, 39.5],
  Philippines: [116.8, 4.5, 127, 21.2],
  "Livermore area, California": [-122.1, 37.45, -121.5, 38],
  "Corpus Christi area, Texas": [-97.65, 27.55, -97.1, 28],
  "Eastern North Carolina": [-79, 33.8, -75.3, 36.6],
  "Oak Grove area, North Carolina": [-77.65, 34.8, -77, 35.27],
  "Cherry Point area, North Carolina": [-77.22, 34.7, -76.55, 35.13],
  "Washington, D.C. area": [-77.25, 38.7, -76.8, 39.05]
};

function namedArea(name) {
  if (areas[name]) return name;
  if (name.includes("Philippines")) return "Philippines";
  if (name.includes("Livermore")) return "Livermore area, California";
  if (name.includes("Corpus Christi")) return "Corpus Christi area, Texas";
  if (name.includes("Anacostia")) return "Washington, D.C. area";
  if (name.includes("North Carolina")) return "Eastern North Carolina";
  return null;
}

function boundsFor(points) {
  const xs = points.map(point => point.longitude);
  const ys = points.map(point => point.latitude);
  const pad = points.length > 1 ? 0.6 : 0.12;
  return [Math.min(...xs) - pad, Math.min(...ys) - pad,
    Math.max(...xs) + pad, Math.max(...ys) + pad];
}

const hasPoint = record => Number.isFinite(record.latitude) && Number.isFinite(record.longitude);

// City reference points for wartime airfield locations named Columbus. The log gives no state.
const columbusCandidates = [
  { location_name: "Columbus, Ohio", latitude: 39.96, longitude: -83.0 },
  { location_name: "Columbus, Indiana", latitude: 39.20, longitude: -85.92 },
  { location_name: "Columbus, Mississippi", latitude: 33.50, longitude: -88.43 },
  { location_name: "Columbus, Georgia", latitude: 32.46, longitude: -84.99 }
];

function inPeriod(record, day) {
  return day && record.date_start && record.date_end && day >= record.date_start && day <= record.date_end;
}

function onSpread(record, entry) {
  return [record.source, ...(record.supporting_sources || [])].some(reference => reference.spread_id === entry.spread_id);
}

function textKey(value) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function matchStop(value, stops) {
  const key = textKey(value);
  if (!key) return null;
  return stops.find(stop => textKey(stop.location_as_written) === key)
    || stops.find(stop => [stop.location_as_written, stop.location_name?.split(",")[0]].some(name => {
      const alias = textKey(name || "");
      return alias && Math.min(key.length, alias.length) >= 6 && (key.startsWith(alias) || alias.startsWith(key));
    }));
}

function rowStops(written, route) {
  if (route.route_stops.length === 1) return route.route_stops;
  const remarks = written.remarks_as_written || "";
  const stated = written.flight_from_as_written && written.flight_to_as_written
    ? [written.flight_from_as_written, written.flight_to_as_written]
    : remarks.split(/\s+(?:to|[-–—])\s+/i);
  if (stated.length !== 2) return [];
  return stated.map(place => {
    const label = place.replace(/\s*\(\?\)\s*$/, "").replace(/\s*\+\s*(?:ret\.?|return)\s*$/i, "").trim();
    return matchStop(label, route.route_stops) || { location_as_written: label };
  });
}

export function assessLocation(entry, day, linked, evidence, findings, written = entry.display_values || {}) {
  const source = { book_id: entry.book_id, entry_id: entry.entry_id, spread_id: entry.spread_id,
    row_number: entry.row_number, pages: entry.source?.pages || null };
  const make = (name, confidence, basis, explanation, records, bounds, extras = {}) => ({
    name, confidence, basis, explanation, bounds, source, evidence_ids: records.map(record => record.id),
    citations: [], stops: [], ...extras
  });
  if (entry.entry_id === "B01-S0046-R03") {
    return make("Eastern North Carolina", "low", "Likely operating area",
      "This entry records a return trip to RW. The March 8 entry links RW to Bogue, and the March 17 entry ends at Bogue. The identity of RW remains open.",
      [], areas["Eastern North Carolina"], { related_rows: ["B01-S0045-R14", "B01-S0046-R02"] });
  }

  if (["B01-S0032-R11", "B01-S0032-R18"].includes(entry.entry_id)) {
    const later = entry.entry_id === "B01-S0032-R11" ? "B01-S0034-R01" : "B01-S0034-R03";
    return make("Eastern North Carolina", "low", "Likely operating area",
      "Joe flew the same aircraft in early September, shortly before logging the Cherry Point to Bogue flight. This is a clue to the operating area for this earlier flight.",
      [], areas["Eastern North Carolina"], { related_rows: [later, "B01-S0034-R07"] });
  }

  const research = findings.find(finding => finding.location && (finding.map_area || namedArea(finding.location)));
  if (research) {
    return make(research.location, research.confidence, research.basis || "Likely operating area", research.summary,
      [], areas[research.map_area || namedArea(research.location)], { citations: research.citations, research_id: research.id });
  }

  const route = linked.find(record => record.location_role === "flight_route" && record.route_stops?.length);
  if (route) {
    const stops = rowStops(written, route);
    if (stops.length) {
      const points = stops.filter(hasPoint);
      const columbus = entry.entry_id === "B01-S0037-R01";
      const candidates = columbus ? columbusCandidates : [];
      const citations = columbus ? [
        { title: "1944 Army and Navy directory of airfields", url: "https://www.airforcebase.net/uploads/directories/Dir_Aflds_19440401.pdf#page=12" },
        { title: "October 1944 War Department listings for Ohio and Indiana", url: "https://www.govinfo.gov/content/pkg/FR-1944-10-10/pdf/FR-1944-10-10.pdf#page=17" }
      ] : [];
      const unknown = points.length !== stops.length;
      const area = entry.book_id === "B02" && day >= "1945-05-22" && day <= "1945-08-12"
        ? "Philippines" : points.some(point => point.location_name?.includes("North Carolina"))
          ? "Southeastern United States" : "Contiguous United States";
      const bounds = candidates.length ? boundsFor([...points, ...candidates])
        : unknown ? areas[area] : boundsFor(points);
      const name = stops.map(stop => stop.location_name || stop.location_as_written).join(" → ");
      const explicit = stops.every(stop => stop.location_as_written && !stop.location_as_written.includes("?"));
      const confidence = explicit ? "high" : route.confidence;
      const explanation = columbus
        ? "The log explicitly records Columbus to St. Louis. The departure state and airfield are unspecified. Dashed lines show possible departures from cities named Columbus with wartime aviation facilities."
        : unknown ? "The log records the named leg. A stop still needs a verified map location."
          : "The line connects the recorded places as a visual guide.";
      return make(name, confidence, stops.length > 1 ? "Recorded endpoints" : "Recorded destination",
        explanation, [route], bounds, { stops, unresolvedStops: unknown, candidates, citations });
    }
  }

  const local = linked.find(record => record.location_role === "local_flying" && record.location_name && hasPoint(record));
  if (local) return make(local.location_name, local.confidence, "Recorded local flying", local.evidence_summary,
    [local], boundsFor([local]));

  const mission = linked.find(record => record.location_role === "mission_area" && record.location_name);
  if (mission) {
    const area = namedArea(mission.location_name);
    if (hasPoint(mission) || area) return make(mission.location_name, mission.confidence, "Recorded mission area",
      mission.evidence_summary + (hasPoint(mission) ? "" : " The map shows the wider country because the mission area has no verified bounds."),
      [mission], hasPoint(mission) ? boundsFor([mission]) : areas[area]);
  }

  const stations = evidence.filter(record => record.book_id === entry.book_id && record.location_name
    && record.location_role === "operating_context" && inPeriod(record, day));
  stations.sort((a, b) => Number(onSpread(b, entry)) - Number(onSpread(a, entry))
    || b.date_start.localeCompare(a.date_start));
  const station = stations[0];
  if (station) {
    const area = namedArea(station.location_name);
    const description = station.id === "JSL-bogue-operating-pattern"
      ? "Bogue is the recurring operating point in this period. This row leaves the individual flight location open."
      : "The dated station evidence supports the operating area for this flight.";
    if (hasPoint(station)) {
      return make(station.location_name + " area", onSpread(station, entry) ? "medium" : "low",
        "Likely operating area", description, [station], boundsFor([station]));
    }
    if (area) return make(area, "low", "Likely operating area", description, [station], areas[area]);
  }

  const philippines = entry.book_id === "B02" && day >= "1945-05-22" && day <= "1945-08-12";
  const area = philippines ? "Philippines" : "Contiguous United States";
  const dated = linked.filter(record => record.location_role !== "gap");
  const clue = findings.find(finding => !finding.location);
  return make(area, "low", "Broad estimate",
    clue?.summary || (philippines ? "The row falls within the Philippine logbook period."
      : "The domestic logbook sequence supports this broad location. The row leaves the airfield open."),
    dated, areas[area], { citations: clue?.citations || [] });
}
