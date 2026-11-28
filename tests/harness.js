const cases = [];
export const test = (name, fn) => cases.push({ name, fn });
export function eq(actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error(`expected ${e}\n     got ${a}`);
}
export function ok(value, message = 'expected truthy') {
  if (!value) throw new Error(message);
}
export async function run(files, out) {
  const lines = [];
  let failed = 0;
  for (const f of files) {
    try { await import(f); } catch (e) { failed++; cases.length; lines.push(`FAIL import ${f}: ${e.message}`); }
  }
  for (const c of cases) {
    try { await c.fn(); lines.push(`ok   ${c.name}`); }
    catch (e) { failed++; lines.push(`FAIL ${c.name}\n     ${e.message}`); }
  }
  out.textContent = lines.join('\n');
  document.title = failed ? `FAIL ${failed}/${cases.length}` : `PASS ${cases.length}`;
}
