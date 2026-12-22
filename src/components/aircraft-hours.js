import { describeAircraft, resolveRepeatedReadings } from "./aviation-reference.js";

const hourFormat = new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const countFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

function flightSeconds(entry, duration) {
  if (entry.fields?.duration_as_written?.state === "unresolved" || !duration) return null;
  if (entry.book_id === "B03") {
    const match = duration.trim().match(/^(?:(\d+)\s+)?([0-5]?\d)$/);
    return match ? (Number(match[1] || 0) * 60 + Number(match[2])) * 60 : null;
  }
  return /^(?:\d+\.?\d*|\.\d+)$/.test(duration.trim())
    ? Math.round(Number(duration) * 3600) : null;
}

function aircraftDetails(entry, values) {
  const field = entry.book_id === "B03" ? "aircraft_make_model_as_written" : "machine_type_as_written";
  const designation = values[field]?.trim();
  if (entry.fields?.[field]?.state === "unresolved") return { name: "Aircraft unidentified" };
  const model = describeAircraft(designation);
  if (model) return model;
  const name = designation && /[a-z]/i.test(designation) && !designation.includes("[")
    ? designation.toUpperCase().replace(/\s+/g, " ") : "Aircraft unidentified";
  return { name };
}

export function summarizeAircraftHours(entries, book = "") {
  const repeated = resolveRepeatedReadings(entries);
  const groups = new Map();
  let seconds = 0;
  let skipped = 0;
  let canceled = 0;
  for (const entry of entries) {
    if (book && entry.book_id !== book) continue;
    if (entry.flight_record_status === "possibly_canceled") {
      canceled++;
      continue;
    }
    const values = { ...entry.display_values, ...repeated.get(entry.entry_id) };
    const duration = flightSeconds(entry, values.duration_as_written);
    if (duration === null) {
      skipped++;
      continue;
    }
    const { name, url } = aircraftDetails(entry, values);
    const group = groups.get(name) || { name, url, seconds: 0, count: 0 };
    group.seconds += duration;
    group.count++;
    groups.set(name, group);
    seconds += duration;
  }
  return { groups: [...groups.values()].sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name)),
    seconds, skipped, canceled };
}

function display(entries, book) {
  const { groups, seconds, skipped, canceled } = summarizeAircraftHours(entries, book);
  const total = document.getElementById("hours-total");
  const status = document.getElementById("hours-status");
  const table = document.getElementById("hours-table");
  const body = table.tBodies[0];
  const longest = groups[0]?.seconds || 1;
  total.textContent = hourFormat.format(seconds / 3600);
  const notes = [];
  if (skipped) notes.push(skipped + " without a usable duration");
  if (canceled) notes.push(canceled + " possibly canceled or erased");
  const count = groups.reduce((sum, group) => sum + group.count, 0);
  status.textContent = count + " log entries counted" + (notes.length ? " · Excluded " + notes.join(" and ") : "") + ".";
  body.replaceChildren();
  for (const { name, url, seconds: duration, count: flights } of groups) {
    const row = body.insertRow();
    const heading = document.createElement("th");
    heading.scope = "row";
    if (url) {
      const reference = document.createElement("a");
      reference.href = url;
      reference.target = "_blank";
      reference.rel = "noopener noreferrer";
      reference.textContent = name;
      reference.setAttribute("aria-label", name + " aircraft details (opens in a new tab)");
      heading.append(reference);
    } else {
      heading.textContent = name;
    }
    row.append(heading);
    const hours = row.insertCell();
    const meter = document.createElement("span");
    meter.className = "hours-bar";
    meter.setAttribute("aria-hidden", "true");
    meter.style.setProperty("--hours-share", duration / longest * 100 + "%");
    hours.append(meter, hourFormat.format(duration / 3600));
    row.insertCell().textContent = countFormat.format(flights);
  }
  table.hidden = !groups.length;
}

if (typeof document !== "undefined") {
  const selector = document.getElementById("hours-book");
  try {
    const response = await fetch(new URL("../data/flight-entries.json", import.meta.url));
    if (!response.ok) throw Error("Flight entries could not be loaded.");
    const { entries } = await response.json();
    if (!Array.isArray(entries)) throw Error("Flight entries could not be read.");
    display(entries, selector.value);
    selector.addEventListener("change", () => display(entries, selector.value));
    selector.disabled = false;
  } catch {
    document.getElementById("hours-status").textContent = "The flight entries couldn’t be loaded. Open this page through the archive’s web server.";
  }
}
