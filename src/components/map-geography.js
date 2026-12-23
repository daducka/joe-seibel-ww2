const thresholds = [0, 2.4, 5, 11, 24, 50];
const styles = {
  lakes: { fill: "#dbe5dc", stroke: "#96aea3", width: 0.55 },
  rivers: { stroke: "#91aaa2", width: 0.65 },
  states: { stroke: "#949584", width: 0.65, dash: [2.5, 2] },
  countries: { stroke: "#757c6f", width: 1.05 }
};

function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export async function loadMapGeography(map, markerLayer) {
  const url = new URL("../assets/world-detail.json", import.meta.url);
  const response = await fetch(url);
  if (!response.ok) return null;
  const { layers, labels } = await response.json();
  const canvas = document.getElementById("map-geography-canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;
  const labelLayer = document.getElementById("map-geography-labels");
  const visibleLabels = new Map();
  const pathCache = new WeakMap();
  const orderedLayers = Object.entries(styles).map(([name, style]) => [layers[name], style]);
  canvas.dataset.ready = "true";

  function paint(view, width, height, scale) {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const pixelsWide = Math.round(width * ratio);
    const pixelsHigh = Math.round(height * ratio);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    context.resetTransform();
    context.clearRect(0, 0, pixelsWide, pixelsHigh);
    const sx = pixelsWide / view.width;
    const sy = pixelsHigh / view.height;
    context.setTransform(sx, 0, 0, sy, -view.x * sx, -view.y * sy);
    const right = view.x + view.width;
    const bottom = view.y + view.height;
    const padding = 2 / scale;
    context.lineJoin = "round";
    context.lineCap = "round";
    for (const [features, style] of orderedLayers) {
      context.strokeStyle = style.stroke;
      context.lineWidth = style.width / scale;
      context.setLineDash((style.dash || []).map(length => length / scale));
      if (style.fill) context.fillStyle = style.fill;
      for (const feature of features) {
        const [level, x1, y1, x2, y2, d] = feature;
        if (scale < thresholds[level]) break;
        if (x2 + padding < view.x || x1 - padding > right || y2 + padding < view.y || y1 - padding > bottom) continue;
        let path = pathCache.get(feature);
        if (!path) {
          path = new Path2D(d);
          pathCache.set(feature, path);
        }
        if (style.fill) context.fill(path, "evenodd");
        context.stroke(path);
      }
    }
  }

  function renderLabels(view, width, height, scale) {
    const occupied = [];
    for (const pin of markerLayer.children) {
      if (pin.hidden) continue;
      const x = parseFloat(pin.style.left) * width / 100;
      const y = parseFloat(pin.style.top) * height / 100;
      const nearbyText = pin.classList.contains("hop-stop") ? pin.lastElementChild?.textContent.length || 0 : 0;
      occupied.push({ left: x - 20, right: x + 20 + nearbyText * 7, top: y - 20, bottom: y + 20 });
    }
    const next = new Set();
    for (const item of labels) {
      const [kind, name, longitude, latitude, level] = item;
      if (scale < thresholds[level]) break;
      if ((kind === "country" && scale > 30) || (kind === "state" && scale > 150)) continue;
      const x = (longitude - view.x) / view.width * width;
      const y = (-latitude - view.y) / view.height * height;
      const labelWidth = Math.max(22, name.length * (kind === "country" ? 7.5 : 6.5));
      const left = kind === "city" ? x - 3 : x - labelWidth / 2;
      const box = { left, right: left + labelWidth + 10, top: y - 8, bottom: y + 8 };
      if (box.left < 4 || box.right > width - 4 || box.top < 4 || box.bottom > height - 4 ||
          occupied.some(other => overlaps(box, other))) continue;
      let label = visibleLabels.get(item);
      if (!label) {
        label = document.createElement("span");
        label.className = "geography-label geography-label-" + kind;
        label.textContent = name;
        labelLayer.append(label);
        visibleLabels.set(item, label);
      }
      label.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
      next.add(item);
      occupied.push(box);
      if (next.size >= 85) break;
    }
    for (const [item, label] of visibleLabels) {
      if (!next.has(item)) {
        label.remove();
        visibleLabels.delete(item);
      }
    }
  }

  let frame = 0;
  function draw() {
    frame = 0;
    const view = map.viewBox.baseVal;
    const { clientWidth: width, clientHeight: height } = map;
    if (!width || !height || !view.width || !view.height) return;
    const scale = Math.min(width / view.width, height / view.height);
    paint(view, width, height, scale);
    renderLabels(view, width, height, scale);
  }
  return () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
}
