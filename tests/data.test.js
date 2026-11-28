import { test, eq, ok } from './harness.js';
import { SCHEMA, parseCSV, toRecords, normalizeDate, buildModel, pickDay, safeUrl } from '../data.js';

export const csv = rows => rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
export function texts(over = {}) {
  const t = {};
  for (const [k, s] of Object.entries(SCHEMA)) t[k] = csv([s.required]);
  return { ...t, ...over };
}
const IT = ['日期', '時間', '行程／地點', '交通方式', '預訂／提醒', '狀態', '重點', '緯度', '經度', '地圖搜尋字'];
const row = (date, place, status = '', lat = '', lon = '') => [date, '上午', place, '', '', status, '', lat, lon, ''];

test('csv quotes, commas, newlines', () =>
  eq(parseCSV('a,b\r\n"x,1","y\n""z"""'), [['a', 'b'], ['x,1', 'y\n"z"']]));
test('csv strips BOM and trailing newline', () => eq(parseCSV('﻿a\n1\n'), [['a'], ['1']]));
test('trim headers, skip blank rows', () =>
  eq(toRecords([[' 日期 ', '時間'], ['', ''], [' 2026-12-23 ', '晚餐']], ['日期', '時間']),
    { records: [{ 日期: '2026-12-23', 時間: '晚餐' }], missing: [] }));
test('dates', () => eq(['2026-12-23', '2026/12/3', '12/25', '第一天', '2026-13-40'].map(normalizeDate),
  ['2026-12-23', '2026-12-03', '2026-12-25', null, null]));
test('pickDay uses Tokyo date and clamps', () => {
  const days = ['2026-12-23', '2026-12-24', '2026-12-27'].map(date => ({ date }));
  eq(pickDay(days, new Date('2026-11-28T12:00:00Z')), 0);
  eq(pickDay(days, new Date('2026-12-23T15:30:00Z')), 1);
  eq(pickDay(days, new Date('2027-01-05T00:00:00Z')), 2);
  eq(pickDay([], new Date()), 0);
});
test('safeUrl', () => eq(['https://a.jp/x', 'javascript:alert(1)', '', 'www.a.jp'].map(safeUrl),
  ['https://a.jp/x', null, null, null]));

test('bad date row is reported with row number, others kept', () => {
  const { model, errors } = buildModel(texts({ itinerary: csv([IT, row('第一天', 'A'), row('2026-12-23', 'B')]) }));
  eq(model.days.map(d => d.items.map(i => i.place)), [['B']]);
  ok(errors.some(e => e.tab === '行程' && e.message.includes('第 2 列')), JSON.stringify(errors));
});
test('wrong tab content reports tab and missing column', () => {
  const { errors } = buildModel(texts({ itinerary: csv([['分類', '內容'], ['a', 'b']]) }));
  ok(errors.some(e => e.tab === '行程' && e.message.includes('行程／地點')), JSON.stringify(errors));
});
test('header-only tab is empty without errors', () => {
  const { model, errors } = buildModel(texts());
  eq([model.packing, errors], [[], []]);
});
test('pending statuses collected', () => {
  const { model } = buildModel(texts({ itinerary: csv([IT, row('2026-12-23', 'A', '待確認'),
    row('2026-12-23', 'B', '已訂位'), row('2026-12-23', 'C', ' 待安排 ')]) }));
  eq(model.pending.map(i => i.place), ['A', 'C']);
});
test('days sorted, row order kept, days without 每日 row still exist', () => {
  const { model } = buildModel(texts({ itinerary: csv([IT, row('2026-12-24', 'z'), row('2026-12-23', 'b'), row('2026-12-23', 'a')]) }));
  eq(model.days.map(d => [d.date, d.items.map(i => i.place), d.title]),
    [['2026-12-23', ['b', 'a'], ''], ['2026-12-24', ['z'], '']]);
});
test('blank or junk coordinates are null, not 0', () => {
  const { model } = buildModel(texts({ itinerary: csv([IT, row('2026-12-23', 'A'), row('2026-12-23', 'B', '', 'x', '127'),
    row('2026-12-23', 'C', '', '26.2', '127.6')]) }));
  eq(model.days[0].items.map(i => [i.lat, i.lon]), [[null, null], [null, null], [26.2, 127.6]]);
});
test('daily info and bookings attach to day', () => {
  const { model } = buildModel(texts({
    daily: csv([SCHEMA.daily.required, SCHEMA.daily.required.map(h => h === '日期' ? '2026/12/23' : h === '標題' ? 'T' : '')]),
    bookings: csv([SCHEMA.bookings.required, ['餐廳', '2026-12-23', 'R', '', '', '已訂位']]),
  }));
  eq([model.days[0].title, model.days[0].bookings.map(b => b.name)], ['T', ['R']]);
});
