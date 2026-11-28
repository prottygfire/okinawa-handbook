// 當日地圖。虛線只表示順序，不是實際路線。
export function mapPoints(items) {
  const points = [];
  for (const { place, lat, lon } of items) {
    if (lat === null || lon === null) continue;
    const last = points[points.length - 1];
    if (last && last.lat === lat && last.lon === lon) last.label += `、${place}`;
    else points.push({ lat, lon, label: place, n: points.length + 1 });
  }
  return points;
}

const LIB = 'https://unpkg.com/leaflet@1.9.4/dist/';
let map = null;
let library = null;
let wanted = null;

function addTag(tag, attrs) {
  return new Promise((resolve, reject) => {
    const el = Object.assign(document.createElement(tag), attrs, { crossOrigin: '', onload: resolve });
    el.onerror = () => { el.remove(); reject(new Error('map library')); };
    document.head.append(el);
  });
}

// 失敗就清掉，下次畫地圖時再試
function loadLeaflet() {
  library ||= Promise.all([
    addTag('link', { rel: 'stylesheet', href: `${LIB}leaflet.css`, integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=' }),
    addTag('script', { src: `${LIB}leaflet.js`, integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' }),
  ]).catch(e => { library = null; throw e; });
  return library;
}

export function renderMap(el, points) {
  if (map) { map.remove(); map = null; }
  wanted = el;
  const L = window.L;
  if (!el || !points.length) { if (el) el.hidden = true; return; }
  if (!L) {
    el.hidden = true;
    // 載好時若使用者已換頁，就不畫
    loadLeaflet().then(() => { if (wanted === el && el.isConnected && window.L) renderMap(el, points); }).catch(() => {});
    return;
  }
  el.hidden = false;
  // 手機上單指留給捲動頁面，雙指仍可縮放移動
  map = L.map(el, { scrollWheelZoom: false, dragging: !L.Browser.mobile });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  const latlngs = points.map(p => [p.lat, p.lon]);
  L.polyline(latlngs, { color: '#d4623a', weight: 3, dashArray: '6 8' }).addTo(map);
  for (const p of points) {
    const popup = document.createElement('div');
    popup.textContent = `${p.n}. ${p.label}`; // 試算表文字，不能當 HTML
    L.marker([p.lat, p.lon], { icon: L.divIcon({ className: 'pin', html: String(p.n), iconSize: [28, 28] }), title: p.label })
      .bindPopup(popup).addTo(map);
  }
  if (latlngs.length === 1) map.setView(latlngs[0], 14);
  else map.fitBounds(latlngs, { padding: [28, 28], maxZoom: 15 });
}
