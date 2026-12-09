import { test, eq, ok } from './harness.js';
import { esc, mapsLink, renderItinerary, renderBookings, renderLive, renderNotes, renderPacking } from '../views.js';

const item = (over = {}) => ({ date: '2026-12-23', time: '上午', place: 'A', transit: '', remind: '', status: '', star: false, lat: null, lon: null, mapQuery: '', ...over });
const day = (over = {}) => ({ date: '2026-12-23', title: '', summary: '', theme: '', highlight: '', hotel: '', weatherPlace: '', lat: null, lon: null, items: [], bookings: [], ...over });
const model = (over = {}) => ({ days: [], bookings: [], links: [], notes: [], packing: [], pending: [], ...over });
const EVIL = '<img src=x onerror=1>';

test('esc escapes <>&"\'', () => eq(esc('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;'));
test('sheet text is escaped everywhere', () => {
  const m = model({
    days: [day({ title: EVIL, items: [item({ place: EVIL, transit: EVIL, status: EVIL, mapQuery: EVIL })] })],
    bookings: [{ type: EVIL, date: '', name: EVIL, detail: EVIL, note: '', status: '' }],
    notes: [{ group: EVIL, text: EVIL }], packing: [{ group: 'g', name: EVIL, note: EVIL }],
    links: [{ group: EVIL, name: EVIL, url: 'https://a.jp', note: EVIL }],
  });
  const html = [renderItinerary(m, 0), renderBookings(m), renderLive(m, null), renderNotes(m), renderPacking(m, new Set())].join('');
  ok(!html.includes('<img src=x'), 'unescaped markup');
});
test('bad link not rendered as anchor', () => {
  const html = renderLive(model({ links: [{ group: 'g', name: '壞', url: 'javascript:alert(1)', note: '' }] }), null);
  ok(html.includes('壞') && !html.includes('javascript:') && !html.includes('<a '), html);
});
test('empty states', () => {
  for (const html of [renderItinerary(model(), 0), renderBookings(model()), renderNotes(model()), renderPacking(model(), new Set())])
    ok(html.includes('class="empty"'), html);
});
test('pending items listed in notes', () =>
  ok(renderNotes(model({ pending: [item({ place: '某店', status: '待確認' })] })).includes('某店')));
test('itinerary has map and weather slots and day count', () => {
  const html = renderItinerary(model({ days: [day(), day({ date: '2026-12-24' })] }), 1);
  ok(html.includes('id="map"') && html.includes('id="day-weather"') && html.includes('第 2 天／共 2 天'), html);
});
test('checked packing item is checked', () => {
  const html = renderPacking(model({ packing: [{ group: 'g', name: '護照', note: '' }] }), new Set(['g|護照']));
  ok(/data-key="g\|護照"\s+checked/.test(html), html);
});
test('live lists every day with no-forecast text', () =>
  eq(renderLive(model({ days: [day(), day({ date: '2026-12-24' })] }), null).match(/尚無預報/g).length, 2));
test('notes explain how to keep it offline', () =>
  ok(renderNotes(model()).includes('加到主畫面')));
test('mapsLink precedence', () => {
  const q = i => decodeURIComponent(mapsLink(i).split('query=')[1]);
  eq([q(item({ mapQuery: 'Q', lat: 1, lon: 2 })), q(item({ lat: 1, lon: 2 })), q(item())], ['Q', '1,2', 'A']);
});
test('urls in reminder and transit become safe links', () => {
  const html = renderItinerary(model({ days: [day({ items: [item({
    remind: '時刻表 https://www.kotsu-okinawa.org/time/50_54_83/down1.html 請查', transit: 'x https://a.jp/?a=1&b=2。' })] })] }), 0);
  ok(html.includes('<a class="src" href="https://www.kotsu-okinawa.org/time/50_54_83/down1.html" target="_blank" rel="noopener">'), 'remind link');
  ok(html.includes('href="https://a.jp/?a=1&amp;b=2"'), 'amp escaped, 。 not in url');
});
test('urls cannot smuggle markup', () => {
  const html = renderItinerary(model({ days: [day({ items: [item({ remind: 'https://a.jp/"onmouseover="x <b>' })] })] }), 0);
  ok(!html.includes('onmouseover="x') && html.includes('&lt;b&gt;') && html.includes('href="https://a.jp/"'), 'unsafe');
});
