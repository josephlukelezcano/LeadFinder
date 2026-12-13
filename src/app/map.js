// Results map: Leaflet with free OpenStreetMap tiles (light use, attribution shown, per the OSM tile usage policy).
import L from "leaflet";

const COLORS = { none: "#ff3b30", needs_redesign: "#ff3b30", dated: "#ff9f0a", good: "#34c759", unchecked: "#0a84ff" };
let map;

/** Draws the search area and one dot per business. onPick(i) runs when a dot's popup button is tapped. */
export function leadMap(el, place, leads, labels, onPick) {
  if (map) { map.remove(); map = null; }
  const pts = leads.map((l, i) => [l, i]).filter(([l]) => Number.isFinite(l.lat) && Number.isFinite(l.lon));
  if (!place || !pts.length) { el.hidden = true; return; }
  map = L.map(el, { scrollWheelZoom: false, zoomControl: true });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(map);
  L.circleMarker([place.lat, place.lon], { radius: 7, color: "#fff", weight: 3, fillColor: "#5e5ce6", fillOpacity: 1 })
    .addTo(map).bindTooltip("Search area");
  for (const [l, i] of pts) {
    // Popup content is built with DOM nodes, so business names are never treated as HTML.
    const box = document.createElement("div");
    const b = document.createElement("b"); b.textContent = l.name;
    const lab = document.createElement("div"); lab.textContent = labels[l.label] || l.label; lab.style.color = COLORS[l.label];
    const go = document.createElement("button"); go.type = "button"; go.className = "map-go"; go.textContent = "Show details";
    go.addEventListener("click", () => { map.closePopup(); onPick(i); });
    box.append(b, lab, go);
    L.circleMarker([l.lat, l.lon], { radius: 8, color: "#fff", weight: 2, fillColor: COLORS[l.label] || "#8e8e93", fillOpacity: 0.95 })
      .addTo(map).bindPopup(box);
  }
  map.fitBounds(L.latLngBounds([[place.lat, place.lon], ...pts.map(([l]) => [l.lat, l.lon])]), { padding: [28, 28], maxZoom: 16 });
}
