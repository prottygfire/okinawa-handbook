import { test, eq, ok } from './harness.js';
import { COVER, DAY_PHOTOS, ALL_PHOTOS, photoFor, photosFor, dayClass, creditList } from '../photos.js';
import { renderItinerary, renderNotes, renderBookings } from '../views.js';
import { renderPrint } from '../print-view.js';

const day = (date, over = {}) => ({ date, title: '', summary: '', highlight: '', hotel: '', theme: '', items: [], bookings: [], ...over });
const model = (over = {}) => ({ days: [], bookings: [], links: [], notes: [], packing: [], pending: [], ...over });
const DATES = ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];

test('photos: cover and every trip day have a file, author, licence and source', async () => {
  eq(Object.keys(DAY_PHOTOS), DATES);
  eq(ALL_PHOTOS.length, 6);
  for (const p of ALL_PHOTOS) {
    ok(p.src && p.alt && p.author && p.license, p.src);
    ok(p.own || p.source.startsWith('https://commons.wikimedia.org/'), `source ${p.src}`);
    ok((await fetch(`../${p.src}`)).ok, `missing ${p.src}`);
  }
});
test('photos: unknown date has no photo; day colours cycle through five', () => {
  eq(photoFor('2027-01-01'), null);
  eq([0, 4, 5].map(dayClass), ['d1', 'd5', 'd1']);
});
test('photos: web day view shows that day photo and colour', () => {
  const html = renderItinerary(model({ days: [day(DATES[0]), day(DATES[1])] }), 1);
  ok(html.includes(DAY_PHOTOS[DATES[1]].src), 'photo');
  ok(html.includes('day-grid d2') && html.includes('date d1'), 'colour classes');
  ok(!renderItinerary(model({ days: [day('2027-01-01')] }), 0).includes('<img'), 'no photo for unknown date');
});
test('photos: cover banner on other pages, credits on notes page', () => {
  ok(renderBookings(model()).includes(COVER.src), 'banner');
  const html = renderNotes(model());
  for (const p of ALL_PHOTOS) ok(html.includes(p.author) && (!p.source || html.includes(p.source)), p.author);
});
test('photos: print has cover, day photos and credits', () => {
  const html = renderPrint(model({ days: DATES.map(d => day(d)) }));
  for (const p of ALL_PHOTOS) ok(html.includes(`src="${p.src}"`) && html.includes(p.author), p.src);
  ok(html.includes('page day d5'), 'day colour');
  ok(creditList().includes('裁切'), 'says photos were cropped');
});
test('photos: offline cache lists every photo', async () => {
  const sw = await (await fetch('../sw.js', { cache: 'no-store' })).text();
  for (const p of ALL_PHOTOS) ok(sw.includes(`./${p.src}`), p.src);
  ok(sw.includes('./photos.js'), 'photos.js');
});
test('photos: 12/26 uses only the user-provided American Village photo, credited as such', () => {
  eq(photosFor('2026-12-26').map(p => p.src), ['img/day4.jpg']);
  const html = renderNotes(model());
  ok(html.includes('使用者提供') && !html.includes('Renate Hano') && !html.includes('Abasaa'), 'credits');
  ok(!renderItinerary(model({ days: DATES.map(d => day(d)) }), 3).includes('day4b'), 'no second photo');
});
