// 試算表 CSV → model。欄位依名稱讀取。
export const SCHEMA = {
  itinerary: { tab: '行程', required: ['日期', '時間', '行程／地點', '交通方式', '預訂／提醒', '狀態', '重點', '緯度', '經度', '地圖搜尋字'] },
  daily: { tab: '每日', required: ['日期', '標題', '簡介', '主題', '今日亮點', '住宿', '天氣地點', '緯度', '經度'] },
  bookings: { tab: '訂位', required: ['類別', '日期', '名稱', '時間／內容', '備註', '狀態'] },
  links: { tab: '連結', required: ['分類', '名稱', '網址', '說明'] },
  notes: { tab: '注意事項', required: ['分類', '內容'] },
  packing: { tab: '打包', required: ['分類', '項目', '說明'] },
};

export function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// line 是試算表上的列號，用來回報問題
function readTable(rows, required) {
  const header = (rows[0] || []).map(h => h.trim());
  const missing = required.filter(h => !header.includes(h));
  const records = [];
  rows.slice(1).forEach((cells, i) => {
    if (cells.every(v => !v.trim())) return;
    const record = {};
    header.forEach((h, c) => { if (required.includes(h)) record[h] = (cells[c] || '').trim(); });
    records.push({ record, line: i + 2 });
  });
  return { records, missing };
}

export function toRecords(rows, required) {
  const { records, missing } = readTable(rows, required);
  return { records: records.map(r => r.record), missing };
}

export function normalizeDate(s) {
  const t = String(s || '').trim();
  const m = t.match(/^(?:(\d{4})[-/])?(\d{1,2})[-/](\d{1,2})$/);
  if (!m) return null;
  const y = Number(m[1] || 2026), mo = Number(m[2]), d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

const num = s => (s !== '' && Number.isFinite(Number(s)) ? Number(s) : null);
function coords(latText, lonText) {
  const lat = num(latText), lon = num(lonText);
  return lat === null || lon === null ? { lat: null, lon: null } : { lat, lon };
}

export function buildModel(texts) {
  const errors = [];
  const tables = {};
  for (const [key, { tab, required }] of Object.entries(SCHEMA)) {
    const { records, missing } = readTable(parseCSV(texts[key] || ''), required);
    if (missing.length) {
      errors.push({ tab, message: `缺少欄位：${missing.join('、')}`, fatal: true });
      tables[key] = [];
    } else tables[key] = records;
  }

  // 有日期欄的分頁：認不得的日期要回報，不能默默消失
  const dated = (key, optional = false) => tables[key].flatMap(({ record, line }) => {
    if (optional && !record['日期']) return [{ record, date: '' }];
    const date = normalizeDate(record['日期']);
    if (date) return [{ record, date }];
    errors.push({ tab: SCHEMA[key].tab, message: `第 ${line} 列日期看不懂：「${record['日期']}」` });
    return [];
  });

  const items = dated('itinerary').map(({ record: r, date }) => ({
    date, time: r['時間'], place: r['行程／地點'], transit: r['交通方式'], remind: r['預訂／提醒'],
    status: r['狀態'], star: r['重點'] !== '', ...coords(r['緯度'], r['經度']), mapQuery: r['地圖搜尋字'],
  }));
  const daily = dated('daily');
  const bookings = dated('bookings', true).map(({ record: r, date }) => ({
    type: r['類別'], date, name: r['名稱'], detail: r['時間／內容'], note: r['備註'], status: r['狀態'],
  }));

  const dates = [...new Set([...items, ...daily].map(x => x.date))].sort();
  const days = dates.map(date => {
    const r = daily.find(d => d.date === date)?.record || {};
    return {
      date, title: r['標題'] || '', summary: r['簡介'] || '', theme: r['主題'] || '',
      highlight: r['今日亮點'] || '', hotel: r['住宿'] || '', weatherPlace: r['天氣地點'] || '',
      ...coords(r['緯度'] || '', r['經度'] || ''),
      items: items.filter(i => i.date === date),
      bookings: bookings.filter(b => b.date === date),
    };
  });

  const model = {
    days,
    bookings,
    links: tables.links.map(({ record: r }) => ({ group: r['分類'], name: r['名稱'], url: r['網址'], note: r['說明'] })),
    notes: tables.notes.map(({ record: r }) => ({ group: r['分類'], text: r['內容'] })),
    packing: tables.packing.map(({ record: r }) => ({ group: r['分類'], name: r['項目'], note: r['說明'] })),
    pending: days.flatMap(d => d.items).filter(i => i.status === '待確認' || i.status === '待安排'),
  };
  return { model, errors };
}

export const todayInTokyo = now =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

// 今天或之後的第一天；旅行結束後停在最後一天
export function pickDay(days, now) {
  const today = todayInTokyo(now);
  const i = days.findIndex(d => d.date >= today);
  return i >= 0 ? i : Math.max(days.length - 1, 0);
}

export function safeUrl(u) {
  try {
    const url = new URL(String(u).trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
}

const CACHE_KEY = 'okinawa-handbook:v1';

// 舊手機（iOS 15 以前）沒有 AbortSignal.timeout
export function timeoutSignal(ms) {
  if (AbortSignal.timeout) return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

export const isStale = (fetchedAt, now) => !fetchedAt || now - new Date(fetchedAt) > 10 * 60 * 1000;

export const csvUrl = (sheetId, tab) =>
  `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(tab)}`;

const keyOf = tab => Object.keys(SCHEMA).find(k => SCHEMA[k].tab === tab);

function readStored(storage) {
  try {
    const { texts, fetchedAt } = JSON.parse(storage.getItem(CACHE_KEY));
    return texts && fetchedAt ? { texts, fetchedAt } : null;
  } catch { return null; }
}

export function readCache(storage) {
  const stored = readStored(storage);
  if (!stored) return null;
  const built = buildModel(stored.texts);
  // 從沒下載成功的分頁，不要說成缺欄位
  const errors = built.errors.map(e => (keyOf(e.tab) && !stored.texts[keyOf(e.tab)]
    ? { ...e, message: '還沒下載到，請連網後重新整理' } : e));
  return { model: built.model, errors, fetchedAt: stored.fetchedAt, source: 'cache' };
}

export async function loadModel({ fetchFn, storage, sheetId, online = navigator.onLine }) {
  const fresh = {};
  const failures = [];
  await Promise.all(Object.entries(SCHEMA).map(async ([key, { tab, required }]) => {
    try {
      const res = await fetchFn(csvUrl(sheetId, tab), { cache: 'no-store', signal: timeoutSignal(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.text();
      // 共用被關掉時會拿到登入頁
      if (body.trimStart().startsWith('<')) throw new Error('拿到的不是資料，請檢查試算表共用設定');
      const { missing } = toRecords(parseCSV(body), required);
      if (missing.length) {
        failures.push({ tab, message: `缺少欄位：${missing.join('、')}（分頁名稱要是「${tab}」）`, fatal: true });
      } else fresh[key] = body;
    } catch (e) {
      failures.push({ tab, message: `讀取失敗：${e.message}`, fatal: true });
    }
  }));

  const stored = readStored(storage);
  const fetched = Object.keys(fresh).length;
  // 瀏覽器擋下登入頁時只看得到「讀取失敗」；有網路卻全部失敗多半是共用被關
  if (!fetched && online) failures.unshift({ tab: '試算表', message: '全部讀不到。如果網路正常，可能是共用設定被關閉', fatal: true });
  if (!fetched && !stored) return { model: null, errors: failures, fetchedAt: null, source: 'none' };

  // 抓不到的分頁沿用上次的內容，其他分頁照常更新
  const texts = { ...stored?.texts, ...fresh };
  const built = buildModel(texts);
  const errors = [...failures, ...built.errors.filter(e => texts[keyOf(e.tab)] && !failures.some(f => f.tab === e.tab))];
  if (!fetched) return { model: built.model, errors, fetchedAt: stored.fetchedAt, source: 'cache' };

  const fetchedAt = new Date().toISOString();
  try { storage.setItem(CACHE_KEY, JSON.stringify({ texts, fetchedAt })); } catch { /* 空間滿了就不快取 */ }
  return { model: built.model, errors, fetchedAt, source: 'network' };
}
