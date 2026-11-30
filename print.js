import { CONFIG } from './config.js';
import { loadModel, readCache } from './data.js';
import { renderPrint } from './print-view.js';

const $ = id => document.getElementById(id);
const store = {
  getItem(k) { try { return localStorage.getItem(k); } catch { return null; } },
  setItem(k, v) { try { localStorage.setItem(k, v); } catch { /* 忽略 */ } },
};

function show(data, note) {
  if (data?.model) {
    const time = new Date(data.fetchedAt).toLocaleString('zh-TW', { hour12: false });
    $('pages').innerHTML = renderPrint(data.model);
    $('pages').querySelector('.page')?.insertAdjacentHTML('beforeend', `<p class="stamp">資料時間 ${time}</p>`);
  }
  $('print').disabled = !data?.model;
  $('note').textContent = note;
}

$('print').addEventListener('click', () => print());

const cached = readCache(store);
show(cached, '讀取最新資料中…');
const result = await loadModel({ fetchFn: (u, o) => fetch(u, o), storage: store, sheetId: CONFIG.sheetId });
const data = result.model ? result : cached;
const photos = () => Promise.all([...document.images].map(img => img.decode().catch(() => {})));
show(data, !data ? '讀不到資料，請連網後重新整理。'
  : result.errors.length ? `有 ${result.errors.length} 個資料問題，印之前請先到手冊查看。` : '已是最新資料。');
await photos();
document.body.dataset.ready = 'true';
