const thresholds = [0, 2.4, 5, 11, 24, 50];

function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export async function loadMapGeography(map, markerLayer) {
  const url = new URL("../assets/world-detail.json", import.meta.url);
  const response = await fetch(url);
  if (!response.ok) return null;
  const { layers, labels } = await response.json();
  const geometry = document.getElementById("map-geography");
  const labelLayer = document.getElementById("map-geography-labels");
  const paths = [];
  // Draw water beneath borders so shorelines and international boundaries stay visible.
  for (const layer of ["lakes", "rivers", "states", "countries"]) {
    for (const [level, d] of layers[layer]) {
      const path = document.createElementNS(map.namespaceURI, "path");
      path.setAttribute("class", "geography-" + layer);
      path.setAttribute("d", d);
      geometry.append(path);
      paths.push({path, level});
    }
  }

  let frame = 0;
  function draw() {
    frame = 0;
    const view = map.viewBox.baseVal;
    const { clientWidth: width, clientHeight: height } = map;
    if (!width || !height || !view.width || !view.height) return;
    const scale = Math.min(width / view.width, height / view.height);
    for (const { path, level } of paths) {
      path.style.display = scale >= thresholds[level] ? "" : "none";
    }

    const mapRect = map.getBoundingClientRect();
    const occupied = [...markerLayer.querySelectorAll(".map-pin, .hop-stop .pin-label")].map(pin => {
      const box = pin.getBoundingClientRect();
      return { left: box.left - mapRect.left - 4, right: box.right - mapRect.left + 4,
        top: box.top - mapRect.top - 4, bottom: box.bottom - mapRect.top + 4 };
    });
    const fragment = document.createDocumentFragment();
    let visible = 0;
    for (const [kind, name, longitude, latitude, level] of labels) {
      if (scale < thresholds[level] || (kind === "country" && scale > 30) || (kind === "state" && scale > 150)) continue;
      const x = (longitude - view.x) / view.width * width;
      const y = (-latitude - view.y) / view.height * height;
      const labelWidth = Math.max(22, name.length * (kind === "country" ? 7.5 : 6.5));
      const left = kind === "city" ? x - 3 : x - labelWidth / 2;
      const box = { left, right: left + labelWidth + 10, top: y - 8, bottom: y + 8 };
      if (box.left < 4 || box.right > width - 4 || box.top < 4 || box.bottom > height - 4 ||
          occupied.some(other => overlaps(box, other))) continue;
      const label = document.createElement("span");
      label.className = "geography-label geography-label-" + kind;
      label.style.left = x + "px";
      label.style.top = y + "px";
      label.textContent = name;
      fragment.append(label);
      occupied.push(box);
      if (++visible >= 85) break;
    }
    labelLayer.replaceChildren(fragment);
  }
  return () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
}
