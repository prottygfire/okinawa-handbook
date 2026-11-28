// Open-Meteo 每日預報（免金鑰）
import { timeoutSignal } from './data.js';

export function weatherUrl(lat, lon) {
  const q = new URLSearchParams({
    latitude: lat, longitude: lon, timezone: 'Asia/Tokyo', forecast_days: '16',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

export function weatherText(code) {
  if (code === 0) return '晴';
  if (code === 1 || code === 2) return '多雲時晴';
  if (code === 3) return '陰';
  if (code === 45 || code === 48) return '霧';
  if (code >= 51 && code <= 57) return '毛毛雨';
  if (code >= 61 && code <= 67) return '雨';
  if (code >= 71 && code <= 77) return '雪';
  if (code >= 80 && code <= 86) return '陣雨';
  if (code >= 95 && code <= 99) return '雷雨';
  return '';
}

export function parseForecast(json) {
  const d = json?.daily;
  const out = {};
  d?.time?.forEach((date, i) => {
    const max = d.temperature_2m_max?.[i], min = d.temperature_2m_min?.[i];
    if (max == null || min == null) return;
    const code = d.weather_code?.[i];
    out[date] = { code, max, min, rain: d.precipitation_probability_max?.[i] ?? null, text: weatherText(code) };
  });
  return out;
}

const KEY = 'okinawa-handbook:weather';

export function readForecast(storage) {
  try { return JSON.parse(storage.getItem(KEY)) || {}; } catch { return {}; }
}

// 每一天用自己的座標查；抓不到的天沿用上次結果
export async function loadForecast(days, { fetchFn, storage }) {
  const byPlace = new Map();
  const out = readForecast(storage);
  await Promise.all(days.filter(d => d.lat !== null).map(async day => {
    const url = weatherUrl(day.lat, day.lon);
    if (!byPlace.has(url)) {
      byPlace.set(url, fetchFn(url, { signal: timeoutSignal(10000) })
        .then(r => (r.ok ? r.json() : null)).then(parseForecast).catch(() => ({})));
    }
    const f = (await byPlace.get(url))[day.date];
    if (f) out[day.date] = f;
  }));
  try { storage.setItem(KEY, JSON.stringify(out)); } catch { /* 忽略 */ }
  return out;
}
