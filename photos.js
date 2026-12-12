// 照片與授權資料（維基共享資源）。內容固定寫在這裡，不來自試算表。
const wiki = name => `https://commons.wikimedia.org/wiki/File:${name}`;
const cc = path => `https://creativecommons.org/${path}/`;
const photo = (file, label, alt, author, license, licensePath, name) =>
  ({ src: `img/${file}.jpg`, label, alt, author, license, licenseUrl: cc(licensePath), source: wiki(name) });

export const COVER = photo('cover', '封面', '渡嘉敷島的海', 'Stephen Oung', 'CC BY 2.0', 'licenses/by/2.0',
  'Japan,_Okinawa_prefecture,_Tokashiki_Island_-_clear_seawater_2009.jpg');

export const DAY_PHOTOS = {
  '2026-12-23': photo('day1', '12/23', '沖繩單軌電車', 'MaedaAkihiko', 'CC0', 'publicdomain/zero/1.0',
    'Okinawa-Monorail_Series1000_Asahimachi.jpg'),
  '2026-12-24': photo('day2', '12/24', '玉泉洞鐘乳石洞', 'FoxyStranger Kawasaki', 'CC BY-SA 3.0', 'licenses/by-sa/3.0',
    'Gyokusendo_Cave_-_panoramio.jpg'),
  '2026-12-25': photo('day3', '12/25', '慶良間阿嘉島的珊瑚礁', 'keiyac', 'CC BY-SA 2.0', 'licenses/by-sa/2.0',
    'Coral_reef_life_near_Akajima_12.jpg'),
  // 使用者自己提供的照片，來源未註明
  '2026-12-26': { src: 'img/day4.jpg', label: '12/26', alt: '北谷美浜美國村', author: '使用者提供', license: '來源未註明', own: true },
  '2026-12-27': photo('day5', '12/27', '北谷美浜美國村', 'Suikotei', 'CC BY-SA 4.0', 'licenses/by-sa/4.0',
    'Mihama_Town_Resort_American_Village_20160720.jpg'),
};

export const ALL_PHOTOS = [COVER, ...Object.values(DAY_PHOTOS)];
export const photoFor = date => DAY_PHOTOS[date] || null;
export const photosFor = date => [DAY_PHOTOS[date]].filter(Boolean);
export const dayClass = index => `d${(index % 5) + 1}`;

export const figure = (p, cls) => p
  ? `<figure class="${cls}"><img src="${p.src}" alt="${p.alt}"><figcaption>${p.alt}｜${p.author}／${p.license}</figcaption></figure>`
  : '';

export const figures = (list, cls) => list.length
  ? `<div class="heros n${list.length}">${list.map(p => figure(p, cls)).join('')}</div>` : '';

export const creditList = () => `<p class="muted">照片除標示「使用者提供」外，皆來自維基共享資源，版面上經裁切。</p><ul class="credits">${ALL_PHOTOS.map(p => {
  const what = p.source ? `<a href="${p.source}" target="_blank" rel="noopener">${p.alt}</a>` : p.alt;
  const lic = p.licenseUrl ? `<a href="${p.licenseUrl}" target="_blank" rel="noopener">${p.license}</a>` : p.license;
  return `<li>${p.label}：${what}，${p.author}，${lic}</li>`;
}).join('')}</ul>`;
