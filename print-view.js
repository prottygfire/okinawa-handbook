// model → 列印版 HTML。文字一律跳脫。
import { safeUrl } from './data.js';
import { esc } from './views.js';

// 紙本不能點，網址改成「來源：」加去掉 https:// 的位址
const plain = s => esc(s).replace(/https?:\/\/([^\s<>"'）)、，。]+)/g, '來源：$1');
import { COVER, photosFor, dayClass, figure, figures, creditList } from './photos.js';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const md = date => date ? `${date.slice(5).replace('-', '/')}` : '';
const mdw = date => `${md(date)}（${WEEK[new Date(`${date}T00:00:00Z`).getUTCDay()]}）`;

export function phones(model) {
  const seen = new Set();
  const out = [];
  for (const item of model.days.flatMap(d => d.items)) {
    // 日本市話／免付費電話；日期與時間不會符合
    for (const phone of `${item.remind} ${item.transit}`.match(/\b0\d{1,3}-\d{2,4}-\d{3,4}\b/g) || []) {
      if (seen.has(phone)) continue;
      seen.add(phone);
      out.push({ name: item.place, phone });
    }
  }
  return out;
}

const badge = status => status
  ? `<span class="tag ${status.startsWith('已') ? 'done' : 'todo'}">${esc(status)}</span>` : '';

const table = (heads, rows, cls = '') => rows.length
  ? `<table class="${cls}"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(cells =>
    `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  : '<p class="muted">（沒有資料）</p>';

function grouped(list, render) {
  const groups = new Map();
  for (const x of list) groups.set(x.group || '其他', [...(groups.get(x.group || '其他') || []), x]);
  return [...groups].map(([name, rows]) => `<div class="group"><h3>${esc(name)}</h3>${render(rows)}</div>`).join('');
}

function cover(model) {
  const first = model.days[0]?.date, last = model.days[model.days.length - 1]?.date;
  const fixed = model.bookings.filter(b => b.type === '交通' || b.type === '住宿');
  return `<section class="page cover">
    ${figure(COVER, 'hero')}
    <h1>沖繩隨身手冊</h1>
    <p class="range">${first ? `${first.slice(0, 4)}　${mdw(first)} – ${mdw(last)}` : ''}</p>
    <h2>行程概覽</h2>
    ${table(['日期', '行程', '住宿'], model.days.map(d => [mdw(d.date), esc(d.title), esc(d.hotel)]))}
    <h2>機票與住宿</h2>
    ${table(['日期', '名稱', '時間／內容', '狀態'], fixed.map(b => [md(b.date), esc(b.name), esc(b.detail), badge(b.status)]))}
  </section>`;
}

function dayPage(day, i, total) {
  const rows = day.items.map(it => [
    esc(it.time),
    `<strong>${it.star ? '★ ' : ''}${esc(it.place)}</strong>${badge(it.status)}`,
    `${it.transit ? `<p>${plain(it.transit)}</p>` : ''}${it.remind ? `<p><b>提醒</b> ${plain(it.remind)}</p>` : ''}`,
  ]);
  return `<section class="page day ${dayClass(i)}">
    ${figures(photosFor(day.date), 'hero')}
    <p class="count">第 ${i + 1} 天／共 ${total} 天　${mdw(day.date)}</p>
    <h2 class="title">${esc(day.title || `${md(day.date)} 行程`)}</h2>
    ${day.summary ? `<p>${esc(day.summary)}</p>` : ''}
    ${day.highlight ? `<p class="highlight"><b>今日亮點</b> ${esc(day.highlight)}</p>` : ''}
    ${day.hotel ? `<p><b>住宿</b> ${esc(day.hotel)}</p>` : ''}
    ${table(['時間', '行程', '交通方式與提醒'], rows, 'plan')}
  </section>`;
}

function bookingPage(model) {
  return `<section class="page">
    <h2 class="title">訂位與票券</h2>
    ${table(['類別', '日期', '名稱', '時間／內容', '備註', '狀態'],
    model.bookings.map(b => [esc(b.type), md(b.date), esc(b.name), esc(b.detail), esc(b.note), badge(b.status)]), 'bookings')}
    <h2>尚未確認（${model.pending.length}）</h2>
    ${model.pending.length ? `<ul class="checks">${model.pending.map(i => `<li>☐ ${md(i.date)}　${esc(i.place)}（${esc(i.status)}）</li>`).join('')}</ul>` : '<p class="muted">都確認了。</p>'}
    <h2>照片來源</h2>
    ${creditList()}
  </section>`;
}

function appendix(model) {
  const links = model.links.map(l => ({ ...l, safe: safeUrl(l.url) })).filter(l => l.safe);
  const calls = phones(model);
  return `<section class="page appendix">
    <h2 class="title">注意事項</h2>
    ${grouped(model.notes, rows => `<ul>${rows.map(n => `<li>${esc(n.text)}</li>`).join('')}</ul>`)}
    <h2>打包清單</h2>
    <div class="columns">${grouped(model.packing, rows => `<ul class="checks">${rows.map(p => `<li>☐ ${esc(p.name)}${p.note ? `<small>　${esc(p.note)}</small>` : ''}</li>`).join('')}</ul>`)}</div>
    ${calls.length ? `<h2>電話（從日本撥打）</h2>${table(['行程', '電話'], calls.map(c => [esc(c.name), esc(c.phone)]))}` : ''}
    ${links.length ? `<h2>網址</h2><ul class="urls">${links.map(l => `<li><b>${esc(l.name)}</b><br>${esc(l.safe)}</li>`).join('')}</ul>` : ''}
  </section>`;
}

export function renderPrint(model) {
  return cover(model)
    + model.days.map((d, i) => dayPage(d, i, model.days.length)).join('')
    + bookingPage(model)
    + appendix(model);
}
