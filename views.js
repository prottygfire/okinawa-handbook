// model → HTML 字串。所有試算表文字都要經過 esc。
import { safeUrl } from './data.js';
import { COVER, photosFor, dayClass, figure, figures, creditList } from './photos.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 提醒／交通文字：先跳脫，再把 http(s) 網址變成連結。網址在跳脫後才比對，所以引號與 < > 進不了 href。
const URL_RE = /https?:\/\/[^\s<>"'）)、，。]+/g;
const stop = u => u.replace(/&(quot|#39|lt|gt);.*$/, '');
export const rich = s => esc(s).replace(URL_RE, m => {
  const url = stop(m);
  return `<a class="src" href="${url}" target="_blank" rel="noopener">來源網站 ↗</a>${m.slice(url.length)}`;
});

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const md = date => date.slice(5).replace('-', '/');
const week = date => WEEK[new Date(`${date}T00:00:00Z`).getUTCDay()];

export function mapsLink(item) {
  const q = item.mapQuery || (item.lat !== null ? `${item.lat},${item.lon}` : item.place);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

const empty = text => `<p class="empty">${esc(text)}</p>`;
const heading = (en, zh, sub = '') =>
  `${figure(COVER, 'banner')}<header class="page-head"><p class="eyebrow">${en}</p><h1>${zh}</h1>${sub ? `<p>${sub}</p>` : ''}</header>`;
const badge = status => status
  ? `<span class="badge ${status.startsWith('已') ? 'done' : 'todo'}">${esc(status)}</span>` : '';

function groupBy(list, key) {
  const groups = new Map();
  for (const x of list) {
    const k = x[key] || '其他';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  }
  return [...groups];
}
const sections = (list, render) => groupBy(list, 'group').map(([name, rows]) =>
  `<section class="block"><h2>${esc(name)}</h2>${render(rows)}</section>`).join('');

function bookingList(bookings, showDate) {
  return `<ul class="rows">${bookings.map(b => `<li>
    <div class="row-title">${showDate && b.date ? `<span class="when">${md(b.date)}</span>` : ''}<strong>${esc(b.name)}</strong>${badge(b.status)}</div>
    ${b.detail ? `<p>${esc(b.detail)}</p>` : ''}${b.note ? `<p class="muted">${esc(b.note)}</p>` : ''}
  </li>`).join('')}</ul>`;
}

function timelineItem(item) {
  const done = item.status.startsWith('已');
  return `<li class="stop${done ? ' done' : ''}">
    <div class="time">${esc(item.time)}</div>
    <div class="body">
      <h3>${item.star ? '<span class="star">★</span> ' : ''}${esc(item.place)}</h3>
      <div class="meta">${badge(item.status)}<a class="nav-link" href="${esc(mapsLink(item))}" target="_blank" rel="noopener">地圖導航 ↗</a></div>
      ${item.remind ? `<p class="remind"><span>提醒</span>${rich(item.remind)}</p>` : ''}
      ${item.transit ? `<details><summary>交通方式</summary><p>${rich(item.transit)}</p></details>` : ''}
    </div>
  </li>`;
}

export function renderItinerary(model, dayIndex) {
  const day = model.days[dayIndex];
  if (!day) return empty('試算表「行程」分頁還沒有資料。');
  const strip = model.days.map((d, i) =>
    `<button type="button" class="date ${dayClass(i)}${i === dayIndex ? ' on' : ''}" data-day="${i}"${i === dayIndex ? ' aria-current="date"' : ''}><b>${md(d.date)}</b><small>${week(d.date)}</small></button>`).join('');
  const facts = [['住宿', day.hotel], ['主題', day.theme]].filter(([, v]) => v)
    .map(([k, v]) => `<div><span class="label">${k}</span><p>${esc(v)}</p></div>`).join('');
  return `<nav class="dates">${strip}</nav>
  <div class="day-grid ${dayClass(dayIndex)}">
    <div class="day-info">
      ${figures(photosFor(day.date), 'hero')}
      <p class="count">第 ${dayIndex + 1} 天／共 ${model.days.length} 天　${md(day.date)}（${week(day.date)}）</p>
      <h1>${esc(day.title || `${md(day.date)} 行程`)}</h1>
      ${day.summary ? `<p class="summary">${esc(day.summary)}</p>` : ''}
      <div id="map" hidden></div>
      <div class="facts"><div id="day-weather" hidden></div>${facts}</div>
      ${day.highlight ? `<section class="block highlight"><h2>今日亮點</h2><p>${esc(day.highlight)}</p></section>` : ''}
    </div>
    <div class="day-plan">
      ${day.items.length ? `<ol class="timeline">${day.items.map(timelineItem).join('')}</ol>` : empty('這天還沒有排行程。')}
      ${day.bookings.length ? `<details class="day-bookings"><summary>這天的訂位與票務</summary>${bookingList(day.bookings, false)}</details>` : ''}
    </div>
  </div>`;
}

export function renderBookings(model) {
  const body = groupBy(model.bookings, 'type').map(([type, rows]) =>
    `<section class="block"><h2>${esc(type)}</h2>${bookingList(rows, true)}</section>`).join('');
  return heading('BOOKINGS', '訂位與票券') + (body || empty('試算表「訂位」分頁還沒有資料。'));
}

export function renderLive(model, forecast) {
  const days = model.days.map(d => {
    const f = forecast?.[d.date];
    return `<li class="forecast"><span class="when">${md(d.date)}</span><span class="where">${esc(d.weatherPlace || '—')}${f?.text ? `<small>${esc(f.text)}</small>` : ''}</span>
      ${f ? `<span class="temp"><b>${Math.round(f.max)}°</b> ${Math.round(f.min)}°</span><span class="rain">${f.rain ?? '—'}%</span>` : '<span class="muted">尚無預報</span>'}</li>`;
  }).join('');
  const links = sections(model.links, rows => `<ul class="rows">${rows.map(l => {
    const url = safeUrl(l.url);
    const inner = `<strong>${esc(l.name)}</strong><p class="muted">${esc(l.note)}</p>`;
    return url ? `<li><a class="link" href="${esc(url)}" target="_blank" rel="noopener"><div>${inner}</div><span>↗</span></a></li>`
      : `<li>${inner}</li>`;
  }).join('')}</ul>`);
  return heading('LIVE', '即時查詢')
    + `<section class="block"><h2>天氣預報</h2>${days ? `<ul class="rows">${days}</ul><p class="muted">降雨欄為降雨機率。資料：Open-Meteo，出發前約兩週起提供。</p>` : empty('還沒有行程日期。')}</section>`
    + links;
}

export function renderNotes(model) {
  const notes = sections(model.notes, rows => `<ul class="bullets">${rows.map(n => `<li>${esc(n.text)}</li>`).join('')}</ul>`);
  const pending = model.pending.length ? `<section class="block"><h2>行程中尚未確認（${model.pending.length}）</h2><ul class="rows">${model.pending.map(i =>
    `<li><div class="row-title"><span class="when">${md(i.date)}</span><strong>${esc(i.place)}</strong>${badge(i.status)}</div></li>`).join('')}</ul></section>` : '';
  const offline = `<section class="block"><h2>沒網路時怎麼看</h2><p>在手機瀏覽器選「加到主畫面」，出發前一天連網開一次。只用瀏覽器分頁的話，iPhone 超過幾天沒開可能會清掉離線內容。</p></section>`;
  const credits = `<section class="block"><h2>照片來源</h2>${creditList()}</section>`;
  return heading('NOTES', '注意事項') + (notes + pending || empty('目前沒有注意事項。')) + offline + credits;
}

export function renderPacking(model, checked) {
  const body = sections(model.packing, rows => `<ul class="checks">${rows.map(p => {
    const key = `${p.group}|${p.name}`;
    return `<li><label><input type="checkbox" data-key="${esc(key)}"${checked.has(key) ? ' checked' : ''}><span><strong>${esc(p.name)}</strong>${p.note ? `<small>${esc(p.note)}</small>` : ''}</span></label></li>`;
  }).join('')}</ul>`);
  return heading('CHECKLIST', '打包清單', '勾選只記在這支裝置上。') + (body || empty('試算表「打包」分頁還沒有資料。'));
}
