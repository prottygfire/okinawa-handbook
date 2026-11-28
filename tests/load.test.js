import { test, eq, ok } from './harness.js';
import { SCHEMA, loadModel, readCache, csvUrl, timeoutSignal, isStale } from '../data.js';
import { csv } from './data.test.js';

function fakeStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}
const KEY = 'okinawa-handbook:v1';
const packingRow = name => csv([SCHEMA.packing.required, ['g', name, '']]);
const server = (override = () => null) => async url => {
  const tab = new URL(url).searchParams.get('sheet');
  const spec = Object.values(SCHEMA).find(s => s.tab === tab);
  const body = override(tab) ?? (tab === '打包' ? packingRow('護照') : csv([spec.required]));
  return { ok: true, status: 200, text: async () => body };
};
const offline = async () => { throw new TypeError('Failed to fetch'); };
async function seeded() {
  const storage = fakeStorage();
  await loadModel({ fetchFn: server(), storage, sheetId: 'ID' });
  return storage;
}

test('csvUrl encodes tab name', () => eq(csvUrl('ID', '行程'),
  'https://docs.google.com/spreadsheets/d/ID/gviz/tq?tqx=out:csv&headers=1&sheet=%E8%A1%8C%E7%A8%8B'));
test('network success caches', async () => {
  const storage = fakeStorage();
  const r = await loadModel({ fetchFn: server(), storage, sheetId: 'ID' });
  eq([r.source, r.errors, r.model.packing[0].name], ['network', [], '護照']);
  eq(readCache(storage).model.packing[0].name, '護照');
});
test('offline returns cache', async () => {
  const r = await loadModel({ fetchFn: offline, storage: await seeded(), sheetId: 'ID' });
  eq([r.source, r.model.packing[0].name], ['cache', '護照']);
  ok(r.errors.length > 0);
});
test('html login page keeps cache and reports', async () => {
  const storage = await seeded();
  const r = await loadModel({ fetchFn: server(() => '<!DOCTYPE html><html>login'), storage, sheetId: 'ID' });
  eq([r.source, readCache(storage).model.packing[0].name], ['cache', '護照']);
  ok(r.errors.some(e => e.message.includes('共用')), JSON.stringify(r.errors));
});
test('missing columns keeps cache', async () => {
  const storage = await seeded();
  const r = await loadModel({ fetchFn: server(tab => (tab === '打包' ? '"x"\n"y"' : null)), storage, sheetId: 'ID' });
  eq([r.source, r.model.packing[0].name], ['network', '護照']);
  ok(r.errors.some(e => e.tab === '打包'), JSON.stringify(r.errors));
});
test('bad date warning still updates cache', async () => {
  const storage = await seeded();
  const bad = csv([SCHEMA.itinerary.required, ['?', '', 'A', '', '', '', '', '', '', '']]);
  const r = await loadModel({ fetchFn: server(tab => (tab === '行程' ? bad : tab === '打包' ? packingRow('新') : null)), storage, sheetId: 'ID' });
  eq([r.source, readCache(storage).model.packing[0].name, r.errors.length], ['network', '新', 1]);
});
test('no cache and offline returns no model but keeps reasons', async () => {
  const r = await loadModel({ fetchFn: offline, storage: fakeStorage(), sheetId: 'ID', online: false });
  eq([r.model, r.errors.length > 0, r.errors.some(e => e.message.includes('共用'))], [null, true, false]);
});
test('online but every tab fails suggests sharing is off', async () => {
  const r = await loadModel({ fetchFn: offline, storage: fakeStorage(), sheetId: 'ID', online: true });
  ok(r.errors.some(e => e.message.includes('共用')), JSON.stringify(r.errors));
});
test('one broken tab does not hold back fresh data of others', async () => {
  const storage = await seeded();
  const fresh = csv([SCHEMA.notes.required, ['交通', '改時間了']]);
  const r = await loadModel({ fetchFn: server(tab => (tab === '打包' ? '<html>' : tab === '注意事項' ? fresh : null)), storage, sheetId: 'ID' });
  eq([r.model.notes[0].text, r.model.packing[0].name], ['改時間了', '護照']);
  eq(readCache(storage).model.notes[0].text, '改時間了');
});
test('partial first load is saved for offline', async () => {
  const storage = fakeStorage();
  await loadModel({ fetchFn: server(tab => (tab === '連結' ? '<html>' : null)), storage, sheetId: 'ID' });
  const cached = readCache(storage);
  eq([cached.model.packing[0].name, cached.errors.map(e => [e.tab, e.message])], ['護照', [['連結', '還沒下載到，請連網後重新整理']]]);
});
test('timeoutSignal works without AbortSignal.timeout', async () => {
  const original = AbortSignal.timeout;
  AbortSignal.timeout = undefined;
  try {
    const signal = timeoutSignal(5);
    eq(signal.aborted, false);
    await new Promise(r => setTimeout(r, 40));
    eq(signal.aborted, true);
  } finally { AbortSignal.timeout = original; }
});
test('isStale after ten minutes', () => {
  const now = new Date('2026-12-24T00:20:00Z');
  eq(['2026-12-24T00:15:00Z', '2026-12-24T00:00:00Z', undefined].map(t => isStale(t, now)), [false, true, true]);
});
test('no cache with one broken tab still shows the rest', async () => {
  const r = await loadModel({ fetchFn: server(tab => (tab === '連結' ? '<html>' : null)), storage: fakeStorage(), sheetId: 'ID' });
  eq([r.source, r.model.packing[0].name], ['network', '護照']);
});
test('corrupt cache returns null', () => eq(readCache(fakeStorage({ [KEY]: '{oops' })), null));
test('full storage does not break loading', async () => {
  const storage = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
  const r = await loadModel({ fetchFn: server(), storage, sheetId: 'ID' });
  eq(r.source, 'network');
});
