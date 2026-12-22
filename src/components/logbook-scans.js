const root = new URL("../../", import.meta.url);

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function link(text, url) {
  const anchor = node("a", text);
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

export function createScanViewer(imageManifest) {
  const template = document.createElement("template");
  template.innerHTML = `  <dialog id="source-dialog" aria-labelledby="source-title">
      <div class="dialog-header">
        <div><p class="kicker">Logbook scans</p><h2 id="source-title">Source scans</h2></div>
        <div class="dialog-actions">
          <button id="scan-zoom-out" type="button" aria-label="Reduce scan size">−</button>
          <button id="scan-zoom-in" type="button" aria-label="Enlarge scans">+</button>
          <form method="dialog"><button type="submit">Close</button></form>
        </div>
      </div>
      <div class="scan-scroll"><div id="scan-pages"></div></div>
    </dialog>`;
  const modal = template.content.firstElementChild;
  document.body.append(modal);
  const byId = id => modal.querySelector("#" + id);
  const manifest = new Map((imageManifest.images || []).map(asset => [asset.asset_id, asset]));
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

  byId("scan-zoom-in").onclick = () => setScanZoom(scanZoom * 1.5);
  byId("scan-zoom-out").onclick = () => setScanZoom(scanZoom / 1.5);
  return { showEntryScans, showEvidenceScans };
}
