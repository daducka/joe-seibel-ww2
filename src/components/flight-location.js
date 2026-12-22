// Approximate display extents in west, south, east, north order.
const areas = {
  "Contiguous United States": [-125, 24, -66, 50],
  "Southeastern United States": [-91, 28, -75, 39.5],
  Philippines: [116.8, 4.5, 127, 21.2],
  California: [-124.5, 32.5, -114, 42.1],
  "Corpus Christi area, Texas": [-97.65, 27.55, -97.1, 28],
  "Eastern North Carolina": [-79, 33.8, -75.3, 36.6],
  "Oak Grove area, North Carolina": [-77.65, 34.8, -77, 35.27],
  "Cherry Point area, North Carolina": [-77.22, 34.7, -76.55, 35.13],
  "Washington, D.C. area": [-77.25, 38.7, -76.8, 39.05]
};

function namedArea(name) {
  if (areas[name]) return name;
  if (name.includes("Philippines")) return "Philippines";
  if (name.includes("Livermore")) return "California";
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

export function assessLocation(entry, day, linked, evidence, findings) {
  const source = {book_id: entry.book_id, entry_id: entry.entry_id, spread_id: entry.spread_id,
    row_number: entry.row_number, pages: entry.source?.pages || null};
  const make = (name, confidence, basis, explanation, records, bounds, citations = [], researchIds = []) => ({
    name, confidence, basis, explanation, bounds, source, evidence_ids: records.map(record => record.id), citations, research_ids: researchIds
  });
  const route = linked.find(record => record.route_stops?.length && record.route_stops.every(hasPoint));
  if (route) {
    return make(route.route_stops.map(stop => stop.location_name || stop.location_as_written).join(" → "),
      route.confidence, "Recorded stops", "The shaded area frames the recorded stops.",
      [route], boundsFor(route.route_stops));
  }
  const direct = linked.find(record => record.location_name && hasPoint(record)
    && ["local_flying", "mission_area"].includes(record.location_role));
  if (direct) {
    return make(direct.location_name, direct.confidence, "Linked location evidence",
      direct.evidence_summary, [direct], boundsFor([direct]));
  }
  const research = findings.find(finding => finding.location && (finding.map_area || namedArea(finding.location)));
  if (research) {
    return make(research.location, research.confidence, research.basis || "Likely operating area", research.summary,
      linked, areas[research.map_area || namedArea(research.location)], research.citations, [research.id]);
  }
  const context = evidence.filter(record => record.book_id === entry.book_id && record.location_name
    && record.location_role === "operating_context" && day && record.date_start <= day && day <= record.date_end);
  const station = context.find(record => [record.source, ...(record.supporting_sources || [])]
    .some(reference => reference.spread_id === entry.spread_id)) || context[0];
  const needsWideArea = linked.some(record => ["flight_route", "mission_area"].includes(record.location_role));
  if (station && !needsWideArea) {
    const sameSpread = [station.source, ...(station.supporting_sources || [])]
      .some(reference => reference.spread_id === entry.spread_id);
    const area = namedArea(station.location_name);
    if (sameSpread && hasPoint(station)) {
      return make(station.location_name + " area", "medium", "Likely operating area",
        station.evidence_summary, [station], boundsFor([station]));
    }
    if (area) return make(area, "low", "Operating-period context", station.evidence_summary, [station], areas[area]);
  }
  const philippines = entry.book_id === "B02" && day >= "1945-05-22" && day <= "1945-08-12";
  const area = philippines ? "Philippines" : "Contiguous United States";
  const anchorIds = philippines ? ["JSL-moret-operating-pattern"]
    : ({ B01: ["JSL-deland-certifications", "JSL-cherry-point-bogue-sept"],
      B02: ["JSL-princeton-1945-cover-note", "JSL-oak-grove-jacksonville-cherry-point"],
      B03: ["JSL-princeton-1946-local-flights"] })[entry.book_id] || [];
  const anchors = evidence.filter(record => anchorIds.includes(record.id));
  return make(area, "low", "Broad geographic estimate",
    "The logbook and associated location evidence support this broad area. The specific field or flight location remains open.",
    [...new Set([...linked, ...context, ...anchors])], areas[area]);
}
