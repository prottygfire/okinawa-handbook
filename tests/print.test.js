import { test, eq, ok } from './harness.js';
import { renderPrint, phones } from '../print-view.js';

const item = (over = {}) => ({ date: '2026-12-23', time: '上午', place: 'A', transit: '', remind: '', status: '', star: false, ...over });
const day = (over = {}) => ({ date: '2026-12-23', title: '', summary: '', highlight: '', hotel: '', items: [], ...over });
const model = (over = {}) => ({ days: [], bookings: [], links: [], notes: [], packing: [], pending: [], ...over });
const EVIL = '<img src=x onerror=1>';

test('print: one section per day with all item details', () => {
  const html = renderPrint(model({ days: [
    day({ items: [item({ place: '機場', transit: '搭單軌', remind: '先領行李' })] }), day({ date: '2026-12-24' })] }));
  eq(html.match(/class="page day /g).length, 2);
  for (const text of ['機場', '搭單軌', '先領行李', '12/24']) ok(html.includes(text), text);
});
test('print: bookings, pending, checkbox list and link addresses', () => {
  const html = renderPrint(model({
    bookings: [{ type: '住宿', date: '2026-12-23', name: '某飯店', detail: '3 晚', note: '', status: '已訂位' }],
    pending: [item({ place: '潛水', status: '待確認' })],
    packing: [{ group: '證件', name: '護照', note: '' }],
    links: [{ group: '官網', name: '巴士', url: 'https://a.jp/x', note: '' }],
  }));
  for (const text of ['某飯店', '潛水', '☐', '護照', 'https://a.jp/x']) ok(html.includes(text), text);
});
test('print: sheet text is escaped and bad links are not printed', () => {
  const html = renderPrint(model({
    days: [day({ title: EVIL, items: [item({ place: EVIL, remind: EVIL })] })],
    bookings: [{ type: EVIL, date: '', name: EVIL, detail: EVIL, note: EVIL, status: EVIL }],
    notes: [{ group: EVIL, text: EVIL }],
    links: [{ group: 'g', name: '壞', url: 'javascript:alert(1)', note: '' }],
  }));
  ok(!html.includes('<img src=x') && !html.includes('javascript:'), 'unsafe output');
});
test('print: phone numbers collected once with their place', () => eq(
  phones(model({ days: [day({ items: [
    item({ place: '壽司', remind: '請先電話確認 098-866-8177' }),
    item({ place: '煙火', remind: '協會 098-926-4455。再打 098-926-4455' }),
    item({ place: '日期', remind: '依 2026/10/19 起版本，13:30→14:26' })] })] })),
  [{ name: '壽司', phone: '098-866-8177' }, { name: '煙火', phone: '098-926-4455' }]));
test('print: urls in reminder are shown as source text, not markup', () => {
  const html = renderPrint(model({ days: [day({ items: [item({ remind: '時刻 https://www.kotsu-okinawa.org/time/a.html 請查' })] })] }));
  ok(html.includes('來源：www.kotsu-okinawa.org/time/a.html') && !html.includes('href="https://www.kotsu'), 'print source');
});
