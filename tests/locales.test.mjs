// English mode must not contain a single Russian letter, and both languages must have the same texts.
import fs from 'node:fs'; import assert from 'node:assert';
const R = new URL('../', import.meta.url), read = f => fs.readFileSync(new URL(f, R), 'utf8'), en = JSON.parse(read('locales/en.json')), ru = JSON.parse(read('locales/ru.json')), CYR = /[А-Яа-яЁё]/;
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => typeof v === 'object' ? flat(v, p + k + '.') : [[p + k, v]]), E = new Map(flat(en)), U = new Map(flat(ru));
assert.deepEqual([...E.keys()], [...U.keys()], 'the same keys');
const own = new Set(['window.phrase_ru', 'window.phrase_en']);
assert.deepEqual([...E].filter(([k, v]) => CYR.test(v) && !own.has(k)), [], 'no Russian in English');
assert.deepEqual([...U].filter(([k, v]) => /[A-Za-z]{4,}/.test(v.replace(/\{\w+\}|Windows|YouTube/g, '')) && !own.has(k)), [], 'no English in Russian');
for (const [k, v] of E) assert.deepEqual((v.match(/\{\w+\}/g) || []).sort(), (U.get(k).match(/\{\w+\}/g) || []).sort(), 'placeholders ' + k);
for (const f of fs.readdirSync(new URL('scene/', R), { recursive: true }).filter(f => /\.(m?js|html|css)$/.test(f) && !/bundle\.js$/.test(f))) assert.ok(!CYR.test(read('scene/' + f.replaceAll('\\', '/'))), 'Russian text inside scene/' + f);
const used = new Set([...read('scene/window.js').matchAll(/\bT\('(\w+)'/g), ...read('scene/window.html').matchAll(/data-t="(\w+)"/g)].map(m => m[1]));
assert.deepEqual([...used].filter(k => !(k in en.window) && k !== 'phrase_'), [], 'texts used by the window exist');
for (const l of ['en', 'ru']) if (fs.existsSync(new URL(`voice/${l}/lines.json`, R))) assert.equal(CYR.test(read(`voice/${l}/lines.json`)), l === 'ru', 'spoken lines ' + l);
console.log('locales: ok,', E.size, 'texts');
