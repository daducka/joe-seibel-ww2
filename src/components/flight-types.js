import { createScanViewer } from "./logbook-scans.js";
import { describeFlightCharacter, resolveRepeatedReadings } from "./aviation-reference.js";

const purposes = ["Combat", "Training", "Other flying", "Unclear"];
const byId = id => document.getElementById(id);
const trainingCodes = /^(?:A|B\d*|BV|BY|C|CE|CV|VC|E|EY|YE)$/;
const strike = /^(?:ATT\.\s*)?STRIKE\b/i;
const tactics = /\bTACT(?:IC(?:AL|S)|S)?\b/i;

function bombingType(remarks, code) {
  if (/\bDIVE[ -]+BOMB/i.test(remarks)) return "Dive bombing";
  if (/\bGLIDE[ -]+BOMB/i.test(remarks)) return "Glide bombing";
  if (/\bLOW[ -]+LEVEL[ -]+BOMB/i.test(remarks)) return "Low-level bombing";
  if (strike.test(remarks)) return "Bombing strike · technique unspecified";
  if (/\bBOMB/i.test(remarks) || /^(?:G|YG)$/.test(code)) return "Bombing · technique unspecified";
  return null;
}

export function classifyFlight(entry, written) {
  const remarks = written.remarks_as_written || "";
  const code = (written.flight_character_as_written || "").trim().toUpperCase().replace(/\.$/, "");
  const day = entry.interpreted_values.normalized_date;
  const bombing = bombingType(remarks, code);
  const gunnery = /^F(?:\(O\))?$|^FY$/.test(code) || /\bGUN(?:NER[YI]|['’]Y)\b/i.test(remarks);
  const tactical = /^(?:K|KY|YK)$/.test(code) || tactics.test(remarks);
  const familiarization = /\b(?:FAM(?:IL(?:IARIZATION)?)?|PRACTICE|PRAC|CHECKED OUT|DUMMY DIVE)\b/i.test(remarks);
  const instrument = /^(?:V|BV|CV|VC)$/.test(code) || /\b(?:INST\b|INSTRUMENTS?\b)/i.test(remarks);
  const activity = bombing || (gunnery ? "Gunnery"
    : tactical ? "Tactical flying" : instrument ? "Instrument flying"
    : familiarization ? "Familiarization and practice"
    : /^B\d*$|^BY$|^A$/.test(code) ? "Student training"
    : /^C$/.test(code) ? "Training for qualified pilots"
    : describeFlightCharacter(code)?.label || "Activity unspecified");

  if (entry.book_id === "B02" && day >= "1945-05-22" && day <= "1945-08-12" && strike.test(remarks)) {
    return { activity, purpose: "Combat", basis: "Wartime Philippine strike remark" };
  }
  if (trainingCodes.test(code) || familiarization) {
    return { activity, purpose: "Training", basis: "Training code or practice wording" };
  }
  if ((bombing || gunnery || tactical) && (entry.book_id === "B01" || day >= "1945-10-01")) {
    return { activity, purpose: "Training", basis: "Likely practice based on the domestic or postwar logbook context" };
  }
  if (/^(?:L|M|N|O|R|S|T|W|X|YL|YO)$/.test(code) || entry.book_id === "B03") {
    return { activity, purpose: "Other flying", basis: entry.book_id === "B03" ? "Civilian logbook" : "Recorded flight character" };
  }
  return { activity, purpose: "Unclear", basis: "The logbook row leaves the purpose open" };
}

export function groupFlightTypes(entries, book = "") {
  const repeated = resolveRepeatedReadings(entries);
  const groups = new Map();
  for (const entry of entries) {
    if (entry.flight_record_status === "possibly_canceled" || (book && entry.book_id !== book)) continue;
    const written = { ...entry.display_values, ...repeated.get(entry.entry_id) };
    const { activity, purpose, basis } = classifyFlight(entry, written);
    const group = groups.get(activity) || { activity, rows: [] };
    group.rows.push({ entry, written, purpose, basis });
    groups.set(activity, group);
  }
  return [...groups.values()].sort((a, b) => b.rows.length - a.rows.length || a.activity.localeCompare(b.activity));
}

function showRows(title, rows, showEntryScans) {
  const dialog = byId("type-dialog");
  byId("type-dialog-title").textContent = title;
  const list = document.createElement("ul");
  list.className = "type-source-rows";
  for (const { entry, written, basis } of rows) {
    const item = document.createElement("li");
    const heading = document.createElement("strong");
    heading.textContent = (entry.interpreted_values.normalized_date || "Date uncertain") + " · " + entry.entry_id;
    const reading = document.createElement("div");
    reading.textContent = [written.flight_character_as_written, written.remarks_as_written].filter(Boolean).join(" · ") || "No flight character or remarks recorded";
    const reason = document.createElement("small");
    reason.textContent = basis;
    const source = document.createElement("button");
    source.type = "button";
    source.className = "type-scan-button";
    source.textContent = "View logbook row";
    source.setAttribute("aria-label", "View highlighted logbook row " + entry.entry_id);
    source.addEventListener("click", () => showEntryScans(entry));
    const header = document.createElement("div");
    header.className = "type-source-row-header";
    header.append(heading, source);
    item.append(header, reading, reason);
    list.append(item);
  }
  byId("type-dialog-content").replaceChildren(list);
  dialog.showModal();
}

function render(entries, book, showEntryScans) {
  const groups = groupFlightTypes(entries, book);
  const table = byId("type-table");
  const body = table.tBodies[0];
  const rows = groups.flatMap(group => group.rows);
  const dive = groups.find(group => group.activity === "Dive bombing")?.rows || [];
  const diveTraining = dive.filter(row => row.purpose === "Training").length;
  const diveCombat = dive.filter(row => row.purpose === "Combat").length;
  const strikes = groups.find(group => group.activity === "Bombing strike · technique unspecified")?.rows
    .filter(row => row.purpose === "Combat").length || 0;
  const highlight = byId("type-highlight");
  highlight.textContent = "Dive bombing · " + diveTraining + " training · " + diveCombat + " explicitly identified in combat."
    + (strikes ? " The log records " + strikes + " combat strike entries without specifying the bombing technique." : "");
  highlight.hidden = false;
  byId("type-status").textContent = rows.length + " log entries counted.";
  body.replaceChildren();
  for (const { activity, rows } of groups) {
    const row = body.insertRow();
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = activity;
    row.append(label);
    for (const purpose of [...purposes, "Total"]) {
      const count = purpose === "Total" ? rows : rows.filter(item => item.purpose === purpose);
      const cell = row.insertCell();
      if (count.length) {
        const control = document.createElement("button");
        const title = activity + " · " + purpose;
        control.type = "button";
        control.textContent = count.length;
        control.setAttribute("aria-label", title + ", " + count.length + " log entries");
        control.addEventListener("click", () => showRows(title, count, showEntryScans));
        cell.append(control);
      } else {
        cell.textContent = "0";
      }
    }
  }
  table.hidden = !groups.length;
}

if (typeof document !== "undefined") {
  const selector = byId("type-book");
  try {
    const [response, manifest] = await Promise.all([
      fetch(new URL("../data/flight-entries.json", import.meta.url)),
      fetch(new URL("../assets/logbook-scans/manifest.json", import.meta.url))
        .then(result => result.ok ? result.json() : {}).catch(() => ({}))
    ]);
    if (!response.ok) throw Error("Flight entries could not be loaded.");
    const { entries } = await response.json();
    const { showEntryScans } = createScanViewer(manifest);
    render(entries, selector.value, showEntryScans);
    selector.addEventListener("change", () => render(entries, selector.value, showEntryScans));
    selector.disabled = false;
  } catch {
    byId("type-status").textContent = "Flight entries couldn’t be loaded. Open this page through the archive’s web server.";
  }
}
