import { test, eq, ok } from './harness.js';
import { mapPoints } from '../map.js';
import { weatherUrl, parseForecast, weatherText } from '../weather.js';

test('mapPoints skips null coords and numbers by timeline order', () =>
  eq(mapPoints([{ place: 'a', lat: 1, lon: 2 }, { place: 'b', lat: null, lon: null }, { place: 'c', lat: 3, lon: 4 }]),
    [{ lat: 1, lon: 2, label: 'a', n: 1 }, { lat: 3, lon: 4, label: 'c', n: 2 }]));
test('mapPoints merges consecutive stops at same spot', () =>
  eq(mapPoints([{ place: 'a', lat: 1, lon: 2 }, { place: 'b', lat: 1, lon: 2 }]),
    [{ lat: 1, lon: 2, label: 'a、b', n: 1 }]));
test('weatherUrl asks for Tokyo daily forecast', () => {
  const u = new URL(weatherUrl(26.2, 127.6));
  eq([u.host, u.searchParams.get('timezone'), u.searchParams.get('forecast_days'), u.searchParams.get('daily')],
    ['api.open-meteo.com', 'Asia/Tokyo', '16', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max']);
});
test('parseForecast maps by date, skips days without values', () => eq(parseForecast({ daily: {
  time: ['2026-12-23', '2026-12-24'], weather_code: [3, null], temperature_2m_max: [21, null],
  temperature_2m_min: [17, null], precipitation_probability_max: [40, null],
} }), { '2026-12-23': { code: 3, max: 21, min: 17, rain: 40, text: '陰' } }));
test('parseForecast tolerates empty json', () => eq(parseForecast({}), {}));
test('weatherText', () => eq([0, 2, 61, 95, 999].map(weatherText), ['晴', '多雲時晴', '雨', '雷雨', '']));
test('page does not wait for the map library', async () => {
  const html = await (await fetch('../index.html', { cache: 'no-store' })).text();
  ok(!html.includes('unpkg.com'), 'index.html still loads the map library up front');
});
