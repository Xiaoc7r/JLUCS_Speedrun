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
  assert.equal(html.match(/<article class="chapter"/g).length, info.chapters + info.notes + 1);
  for (const [, a, b] of source.matchAll(/^### (\d+)\.(\d+)\b/gm)) {
    assert.ok(ids.includes('s-' + a + '-' + b));
  }
  for (const [, asset, url] of (await read('./assets/SOURCES.md')).matchAll(
    /(figure-\d+.png): (https:\S+)/g,
  )) {
    if (source.includes(url)) assert.ok(html.includes('./assets/' + asset));
  }
});
test('search, articles and internal links resolve', async () => {
  assert.equal(new Set(ids).size, ids.length);
  const destinations = new Set([...ids, 'home', 'write', 'saved']);
  for (const row of [...data.items, ...JSON.parse(await read('./dist/search.json'))]) {
    if (row.href) assert.ok(row.href.startsWith('https://github.com/Xiaoc7r/JLUCS_Speedrun/tree/main/'));
    else assert.ok(destinations.has(row.id), row.id);
  }
  for (const [, hash] of html.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(destinations.has(hash), hash);
  }
  assert.equal(Object.keys(data.sources).length, info.notes);
  assert.equal(data.items.length, info.notes + info.chapters + 1);
});
test('course list takes only semester directories', () => {
  assert.ok(info.courses > 0);
  const out = courses(['2025-大二下-java', 'README.md', '2026-大三上-测试课程', 'website']);
  assert.equal(out.length, 2);
  assert.equal(out.find((c) => c.term === '大三上').title, '测试课程');
});

test('topics, cross references and search stay in sync', async () => {
  const search = JSON.parse(await read('./dist/search.json'));
  assert.equal(data.materials.length, info.courses);
  assert.ok(info.topics >= 9 && info.questions > 0);
  const anchors = new Set(search.map((row) => row.id));
  for (const [, id] of html.matchAll(/<summary><h[23] id="([^"]+)"/g)) assert.ok(anchors.has(id), id);
  for (const [key, targets] of Object.entries(data.related)) {
    assert.ok(ids.includes(key), key);
    for (const id of targets) assert.ok(ids.includes(id), id);
  }
  assert.equal(html.match(/<details class="question"/g).length, info.questions + info.projectQuestions);
  assert.doesNotMatch(
    JSON.stringify(data.sources),
    /面试官您好|my name is|当前内容暂时无法|暂时无法在飞书|\[图片\]/i,
  );
});

test('guide revisions render as links, paragraphs and separate interview answers', async () => {
  const search = JSON.parse(await read('./dist/search.json'));
  const guide = html.split('<script type="application/json" id="catalog"')[0];
  assert.ok(guide.includes('https://leetcode.cn/studyplan/top-100-liked/'));
  assert.ok(guide.includes('https://codetop.cc/home'));
  assert.ok(!guide.includes('**08.01到12月末'));
  assert.match(guide, /<a href="#s-2-7">前面2.7已经说的很清楚了。<\/a>/);
  assert.match(guide, /<strong>尽量对于简历上每一个字[^<]+<\/strong>/);
  assert.match(guide, /<h3 id="s-4-7">4.7 拿到一个 Offer/);
  assert.ok(!ids.includes('s-4-8'));
  assert.ok(guide.split('id="afterword"')[1].split('</article>')[0].match(/<p>/g).length >= 12);
  for (const [id, word] of [
    ['note-dovideo', 'Critic'],
    ['note-cityhub', '一人一单'],
  ]) {
    assert.ok(search.some((r) => r.chapter === id && r.topic && r.title.includes(word)));
  }
  const published = html + JSON.stringify(search);
  assert.doesNotMatch(published, /面试官您好，我是|my\.feishu\.cn\/sync/i);
});
