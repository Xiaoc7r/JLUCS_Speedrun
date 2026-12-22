import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { courses } from './catalog.mjs';

const read = (file) => readFile(new URL(file, import.meta.url), 'utf8');
const html = await read('./dist/index.html');
const info = JSON.parse(await read('./dist/build-info.json'));
const data = JSON.parse(html.match(/id="catalog">(.+?)<\/script>/s)[1]);
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

test('README chapters, section links and images', async () => {
  const source = await read('../README.md');
  assert.equal(createHash('sha256').update(source).digest('hex'), info.sha256);
  assert.equal(info.chapters, source.match(/<summary><h2>/g).length + 1);
  assert.equal(html.match(/<article class="chapter"/g).length, info.chapters + info.notes);
  for (const [, a, b] of source.matchAll(/^### (\d+)\.(\d+)\b/gm)) {
    assert.ok(ids.includes('s-' + a + '-' + b));
  }
  for (const [, asset, url] of (await read('./assets/SOURCES.md')).matchAll(
    /(figure-\d+.png): (https:\S+)/g,
  )) {
    if (source.includes(url)) assert.ok(html.includes('./assets/' + asset));
  }
});
test('search, articles and internal links resolve', () => {
  assert.equal(new Set(ids).size, ids.length);
  const destinations = new Set([...ids, 'home', 'write', 'saved']);
  for (const row of [...data.items, ...data.search]) {
    if (row.href) assert.ok(row.href.startsWith('https://github.com/Xiaoc7r/JLUCS_Speedrun/tree/main/'));
    else assert.ok(destinations.has(row.id), row.id);
  }
  for (const [, hash] of html.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(destinations.has(hash), hash);
  }
  assert.equal(Object.keys(data.sources).length, info.notes);
  assert.equal(data.items.length, info.notes + info.chapters + info.courses);
});
test('course list takes only semester directories', () => {
  assert.ok(info.courses > 0);
  const out = courses(['2025-大二下-java', 'README.md', '2026-大三上-测试课程', 'website']);
  assert.equal(out.length, 2);
  assert.equal(out.find((c) => c.term === '大三上').title, '测试课程');
});
