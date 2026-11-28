import { CONFIG } from './config.js';
import { buildModel, loadModel, readCache, pickDay, isStale, todayInTokyo } from './data.js';
import { renderItinerary, renderBookings, renderLive, renderNotes, renderPacking, esc } from './views.js';
import { mapPoints, renderMap } from './map.js';
import { loadForecast, readForecast } from './weather.js';

const PACKED_KEY = 'okinawa-handbook:packed';
const THEME_KEY = 'okinawa-handbook:theme';
const TABS = ['itinerary', 'bookings', 'live', 'notes', 'packing'];
const $ = id => document.getElementById(id);

// 無痕模式等情況 localStorage 可能丟錯
const store = {
  getItem(k) { try { return localStorage.getItem(k); } catch { return null; } },
  setItem(k, v) { try { localStorage.setItem(k, v); } catch { /* 忽略 */ } },
};

const state = { data: null, day: null, loading: false, demo: !CONFIG.sheetId, forecast: null, failures: [], seenToday: todayInTokyo(new Date()) };

function checkedSet() {
  try { return new Set(JSON.parse(store.getItem(PACKED_KEY)) || []); } catch { return new Set(); }
}
const currentTab = () => (TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'itinerary');

function dayIndex() {
  const days = state.data.model.days;
  const i = days.findIndex(d => d.date === state.day);
  return i >= 0 ? i : pickDay(days, new Date());
}

function render() {
  const tab = currentTab();
  for (const a of document.querySelectorAll('.tabs a')) a.toggleAttribute('data-on', a.hash === `#${tab}`);
  const view = $('view');
  view.dataset.tab = tab;
  if (!state.data) {
    view.innerHTML = `<p class="empty">${state.loading ? '載入中…' : '讀不到資料。請連上網路後按「重新整理」。'}</p>`;
    return;
  }
  const { model } = state.data;
  const views = {
    itinerary: () => renderItinerary(model, dayIndex()),
    bookings: () => renderBookings(model),
    live: () => renderLive(model, state.forecast),
    notes: () => renderNotes(model),
    packing: () => renderPacking(model, checkedSet()),
  };
  view.innerHTML = views[tab]();
  view.querySelector('.dates .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  const day = tab === 'itinerary' ? model.days[dayIndex()] : null;
  renderMap($('map'), day ? mapPoints(day.items) : []);
  renderDayWeather(day);
}

function renderDayWeather(day) {
  const el = $('day-weather');
  const f = day && state.forecast?.[day.date];
  if (!el || !f) return;
  el.hidden = false;
  el.innerHTML = `<span class="label">天氣</span><p>${esc(day.weatherPlace)} ${Math.round(f.max)}/${Math.round(f.min)}°C・${esc(f.text)}${f.rain === null ? '' : `・降雨 ${esc(f.rain)}%`}</p>`;
}

async function refreshWeather() {
  if (!state.data || !navigator.onLine) return;
  const before = JSON.stringify(state.forecast);
  state.forecast = await loadForecast(state.data.model.days, { fetchFn: (u, o) => fetch(u, o), storage: store });
  if (JSON.stringify(state.forecast) === before) return;
  // 行程頁只補天氣欄，不重畫整頁
  if (currentTab() === 'itinerary') renderDayWeather(state.data.model.days[dayIndex()]);
  else if (currentTab() === 'live') render();
}

function renderStatus() {
  const parts = [];
  if (state.demo) parts.push('示範資料（尚未連接試算表）');
  else {
    if (state.loading) parts.push('更新中…');
    if (!navigator.onLine) parts.push('離線');
    if (state.data) parts.push(`資料時間 ${new Date(state.data.fetchedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}`);
  }
  const errors = state.data?.errors || state.failures;
  $('status').innerHTML = `<span>${esc(parts.join('・'))}</span>` + (errors.length
    ? `<details class="errors"><summary>資料有 ${errors.length} 個問題</summary><ul>${errors.map(e => `<li>「${esc(e.tab)}」${esc(e.message)}</li>`).join('')}</ul></details>` : '');
}

async function refresh() {
  if (state.demo || state.loading) return;
  state.loading = true;
  renderStatus();
  const before = JSON.stringify(state.data?.model);
  const result = await loadModel({ fetchFn: (u, o) => fetch(u, o), storage: store, sheetId: CONFIG.sheetId });
  state.loading = false;
  if (result.model) state.data = result;
  state.failures = result.model ? [] : result.errors;
  const days = state.data?.model.days || [];
  if (days.length) $('range').textContent = range(days);
  renderStatus();
  // 內容沒變就不重畫，保留捲動位置與展開狀態
  if (!before || JSON.stringify(state.data?.model) !== before) render();
}

const range = days => [days[0], days[days.length - 1]].map(d => d.date.slice(5).replace('-', '/')).join(' – ');

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('theme').textContent = theme === 'dark' ? '☀' : '☾';
}

// 從背景切回來：跨日就跳回今天，資料舊了就重抓
async function resume() {
  if (document.visibilityState !== 'visible') return;
  const today = todayInTokyo(new Date());
  if (today !== state.seenToday) {
    state.seenToday = today;
    state.day = null;
    render();
  }
  if (isStale(state.data?.fetchedAt, new Date())) {
    await refresh();
    await refreshWeather();
  }
}

async function start() {
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  state.forecast = readForecast(store);
  setTheme(store.getItem(THEME_KEY) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  $('theme').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    store.setItem(THEME_KEY, next);
    setTheme(next);
  });
  $('reload').addEventListener('click', async () => { await refresh(); await refreshWeather(); });
  $('view').addEventListener('click', e => {
    const button = e.target.closest('[data-day]');
    if (!button) return;
    state.day = state.data.model.days[Number(button.dataset.day)].date;
    render();
    scrollTo(0, 0);
  });
  $('view').addEventListener('change', e => {
    const key = e.target.dataset?.key;
    if (!key) return;
    const set = checkedSet();
    if (e.target.checked) set.add(key); else set.delete(key);
    store.setItem(PACKED_KEY, JSON.stringify([...set]));
  });
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
  addEventListener('online', refresh);
  addEventListener('offline', renderStatus);
  document.addEventListener('visibilitychange', resume);

  if (state.demo) {
    const { DEMO } = await import('./tests/fixtures.js');
    state.data = { ...buildModel(DEMO), fetchedAt: new Date().toISOString() };
    $('reload').hidden = true;
  } else {
    state.data = readCache(store);
    state.loading = !state.data;
  }
  if (state.data?.model.days.length) $('range').textContent = range(state.data.model.days);
  render();
  renderStatus();
  state.loading = false;
  await refresh();
  await refreshWeather();
}

start();
