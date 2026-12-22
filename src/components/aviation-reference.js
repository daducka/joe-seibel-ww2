const navyMuseum = "https://www.history.navy.mil/content/history/museums/nnam/explore/collections/aircraft/";
const navyAircraft = "https://www.history.navy.mil/content/history/nhhc/browse-by-topic/communities/naval-aviation/notable-aircraft.html";
const navyDesignations = "https://www.history.navy.mil/content/dam/nhhc/research/histories/naval-aviation/pdf/APP05.PDF#page=17";
const museumCollection = "https://www.history.navy.mil/content/history/museums/nnam/explore/collections/aircraft.html";

const aircraft = [
  [/^N2S(?:[1-5])?$/, "Stearman Kaydet", navyMuseum + "n/n2s-kaydet.html"],
  [/^N2T(?:1)?$/, "Timm Tutor", navyMuseum + "n/n2t-tutor.html"],
  [/^SBD(?:[1-6])?$/, "Douglas Dauntless", "https://airandspace.si.edu/collection-objects/douglas-sbd-6-dauntless/nasm_A19610109000"],
  [/^SNJ(?:[1-7]C?)?$/, "North American Texan", navyMuseum + "s/snj-texan.html"],
  [/^SNV(?:[12])?$/, "Vultee Valiant", "https://www.history.navy.mil/our-collections/photography/us-navy-aircraft/scout-trainer.html"],
  [/^SB2C(?:[1-5][ACE]?)?$/, "Curtiss Helldiver", "https://airandspace.si.edu/stories/editorial/restoring-museums-%E2%80%9Cbattling-beast%E2%80%9D-curtiss-sb2c-5-helldiver"],
  [/^SBF(?:[134])?$/, "Helldiver (Canadian Fairchild)", navyDesignations],
  [/^SBW(?:[1345])?$/, "Helldiver (Canadian Car & Foundry)", navyDesignations],
  [/^F6F(?:[35][NP]?)?$/, "Grumman Hellcat", navyMuseum + "f/f6f-3-hellcat.html"],
  [/^F4U$/, "Vought Corsair", navyAircraft],
  [/^R4D$/, "Douglas Skytrain", navyAircraft],
  [/^SNB2C?$/, "Beechcraft Navigator", navyAircraft],
  [/^N3N$/, "Naval Aircraft Factory N3N", museumCollection],
  [/^OY1$/, "Stinson Sentinel", museumCollection],
  [/^PBJ1H$/, "North American Mitchell", navyAircraft],
  [/^CUBJ4A$/, "Piper Cub Coupe", "https://pimaair.org/museum-aircraft/piper-j-4a/"],
  [/^CUBL4$/, "Piper Grasshopper", "https://www.nationalmuseum.af.mil/Visit/Museum-Exhibits/Fact-Sheets/Display/Article/197424/piper-l-4a-grasshopper/"],
  [/^TAYLORCRAFTBC12D?(?:BC12D?)?$/, "Taylorcraft BC-12", "https://pimaair.org/museum-aircraft/taylorcraft-bc-12d/", true],
  [/^AERONCAAC7(?:AC7)?$/, "Aeronca", "https://www.aviation.govt.nz/assets/aircraft/type-acceptance-reports/Aeronca_Champion_7_Series_Rev1.pdf#page=7", true]
];

const flightTypes = {
  A: "Regular-student training", B: "Reserve-student training", C: "Training for qualified pilots",
  E: "Familiarization and practice", F: "Gunnery", G: "Bombing", H: "Torpedo work",
  I: "Observation", J: "Scouting", K: "Tactical flying", L: "Navigation", M: "Transportation",
  N: "Aircraft ferrying", O: "Utility flying", P: "Photography and mapping", Q: "Weather observation",
  R: "Aircraft testing", S: "Experimental flying", T: "Administrative flying", U: "Extended flying",
  V: "Instrument flying", W: "Emergency or relief work", X: "Communications flying",
  Y: "Night flying", Z: "Special flight"
};
const compoundTypes = {
  BV: "Reserve-student instrument training", BY: "Reserve-student night training",
  CE: "Familiarization or practice for qualified pilots", CV: "Instrument training for qualified pilots",
  VC: "Instrument training for qualified pilots", EY: "Night familiarization and practice",
  YE: "Night familiarization and practice", FY: "Night gunnery", KY: "Night tactical flying",
  YK: "Night tactical flying", YG: "Night bombing", YL: "Night navigation", YO: "Night utility flying"
};
export const flightCodeReference = "https://www.nasflmuseum.com/aviation-diaries.html";

export function describeAircraft(value) {
  const compact = value?.toUpperCase().replace(/[\s.·–—-]+/g, "");
  if (!compact) return null;
  const match = aircraft.find(([pattern]) => pattern.test(compact));
  if (!match) return null;
  const [,name,url,related] = match;
  return { name, url, related };
}

export function describeFlightCharacter(value) {
  const code = value?.trim().toUpperCase().replace(/\.$/, "");
  if (!code) return null;
  if (Object.hasOwn(flightTypes, code)) return { label: flightTypes[code], likely: false };
  if (Object.hasOwn(compoundTypes, code)) return { label: compoundTypes[code], likely: true };
  return null;
}

const dittoMark = /^(?:〃+|["“”″]+|['‘’′]+|\/\/+)$/;

function inheritedReading(entry, field, value, previousValue) {
  const mark = value.replace(/\s/g, "");
  if (dittoMark.test(mark)) return previousValue;
  // These spreads use additional repeat strokes in specific columns.
  const machineRepeat = field === "machine_type_as_written"
    && (entry.spread_id === "B02-S0012" && mark === "/"
      || entry.spread_id === "B02-S0013" && ["/", "✓"].includes(mark));
  const pilotRepeat = field === "pilot_as_written" && entry.spread_id === "B02-S0012"
    && ["/", "-"].includes(mark);
  if (machineRepeat || pilotRepeat) return previousValue;
  // Preserve a literal prefix such as DIV. and carry forward only the matching word.
  if (field === "remarks_as_written" && value.includes("〃")) {
    const tokens = value.split(/\s+/);
    const previousTokens = previousValue?.split(/\s+/);
    if (previousTokens?.length !== tokens.length) return undefined;
    return tokens.map((token, index) => token === "〃" ? previousTokens[index] : token).join(" ");
  }
  if (/^[-–—]$/.test(mark)) {
    if (field === "machine_type_as_written" && describeAircraft(previousValue)) return previousValue;
    if (field === "flight_character_as_written" && describeFlightCharacter(previousValue)) return previousValue;
    return undefined;
  }
  return value;
}

export function resolveRepeatedReadings(entries) {
  const sorted = [...entries].sort((a, b) => a.spread_id.localeCompare(b.spread_id) || a.row_number - b.row_number);
  const resolved = new Map();
  let previous;
  let readings = {};
  for (const entry of sorted) {
    if (previous?.spread_id !== entry.spread_id || previous.row_number + 1 !== entry.row_number) readings = {};
    const next = {};
    for (const [field, literal] of Object.entries(entry.display_values || {})) {
      if (field === "date_as_written" || field === "month_or_year_context_as_written") continue;
      const value = literal?.trim();
      if (!value || /\[illegible\]/i.test(value) || entry.open_fields?.includes(field)) continue;
      const reading = inheritedReading(entry, field, value, readings[field]);
      if (reading !== undefined) next[field] = reading;
    }
    readings = next;
    resolved.set(entry.entry_id, readings);
    previous = entry;
  }
  return resolved;
}
