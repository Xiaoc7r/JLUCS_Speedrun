import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { marked } from './vendor/marked.esm.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(dir);
const dist = path.join(dir, 'dist');
await fs.mkdir(path.join(dist, 'assets'), { recursive: true });
const source = await fs.readFile(path.join(root, 'README.md'), 'utf8');
const sourceHash = createHash('sha256').update(source).digest('hex');
let markdown = source.replace(/^\uFEFF/, '');

markdown = markdown.replace(/^\[\*\*在线阅读 · 吉大计算机求职知识库 →\*\*\].*$/m, '');
const sources = await fs.readFile(path.join(dir, 'assets/SOURCES.md'), 'utf8');
const imageSources = [...sources.matchAll(/(figure-\d+\.png): (https:\/\/\S+)/g)];
for (const [, filename, url] of imageSources) {
  await fs.copyFile(path.join(dir, 'assets', filename), path.join(dist, 'assets', filename));
  markdown = markdown.replaceAll(url, './assets/' + filename);
}
const escape = (s) =>
  s.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
const clean = (s) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/\*\*/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
const matches = [
  ...markdown.matchAll(/<details>\s*<summary><h2>(.*?)<\/h2><\/summary>([\s\S]*?)<\/details>/g),
];
if (!matches.length) throw new Error('Missing README chapters');
const intro = markdown
  .slice(0, matches[0].index)
  .replace(/<a id="part-1"><\/a>/g, '')
  .replace(/\n---\s*$/, '');
const chapters = [
  { id: 'intro', title: '前言', markdown: intro },
  ...matches.map((m, i) => ({
    id: i < matches.length - 1 ? `part-${i + 1}` : 'afterword',
    title: clean(m[1]),
    markdown: `## ${m[1]}\n\n${m[2]}`,
  })),
];

import { icon } from './icons.js';
import { guide, categories, courses, arrange } from './catalog.mjs';

const folders = execFileSync('git', ['ls-tree', '--name-only', '-z', 'HEAD'], {
  cwd: root,
  encoding: 'utf8',
}).split('\0');
const materials = courses(folders);
const notes = [];
for (const category of categories) {
  const folder = path.join(root, 'library', category);
  const entries = await fs.readdir(folder, { withFileTypes: true }).catch((e) => {
    if (e.code === 'ENOENT') return [];
    throw e;
  });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const file = 'library/' + category + '/' + entry.name;
    const id = 'note-' + encodeURIComponent(entry.name.slice(0, -3)).replaceAll('%', '_');
    if (notes.some((n) => n.id === id)) throw Error('Duplicate article name: ' + file);
    const markdown = await fs.readFile(path.join(root, file), 'utf8');
    const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim();
    if (!title) throw Error('Missing # title: ' + file);
    notes.push({ id, category, file, markdown, title });
  }
}

const pages = [...chapters, ...notes];
const ids = new Set(pages.map((p) => p.id));
const search = [];
for (const page of pages) {
  const renderer = new marked.Renderer();
  page.headings = [];
  let sequence = 0;
  renderer.heading = ({ tokens, depth }) => {
    const text = marked.Parser.parseInline(tokens);
    const title = clean(text);
    const number = !page.file && title.match(/^(\d+\.\d+)\b/);
    const id = number ? 's-' + number[1].replace('.', '-') : page.id + '-h-' + ++sequence;
    if (ids.has(id)) throw Error('Duplicate heading: ' + id);
    ids.add(id);
    page.headings.push({ id, title, depth });
    return `<h${depth} id="${id}">${text}<a class="heading-anchor" href="#${id}" aria-label="链接到此节">#</a></h${depth}>\n`;
  };
  page.html = marked
    .parse(page.markdown, { renderer, gfm: true })
    .replace(/<img(?=\s)/g, '<img loading="lazy" decoding="async"')
    .replace(/<a href="https?:\/\/[^"]+"/g, '$& target="_blank" rel="noopener noreferrer"');
  const plain = (html) =>
    clean(html.replace(/<a class="heading-anchor".*?<\/a>/g, '').replace(/<[^>]+>/g, ' ')).replace(
      /\s+/g,
      ' ',
    );
  page.excerpt = plain(page.html.match(/<p>([\s\S]+?)<\/p>/)?.[1] || '').slice(0, 105);
  page.meta = '约 ' + Math.max(1, Math.ceil(plain(page.html).length / 450)) + ' 分钟';
  const parts = page.html.split(/(?=<h3 id="s-)/);
  for (const part of parts) {
    const heading = page.headings.find((h) => part.startsWith('<h3 id="' + h.id + '"'));
    search.push({
      chapter: page.id,
      id: heading?.id || page.id,
      title: heading?.title || page.title,
      text: plain(part),
    });
  }
}
const items = arrange(
  chapters,
  notes.map((n) => ({ id: n.id, title: n.title, category: n.category, text: n.excerpt, meta: n.meta })),
  materials,
);
search.push(...materials);
const nav = pages
  .map((c) => {
    const sections = c.headings.filter((h) => h.depth === (c.file ? 2 : 3));
    return `<details class="nav-group" open>
    <summary><a href="#${c.id}" data-chapter="${c.id}">${escape(c.title)}</a>${sections.length ? '<span class="chevron"></span>' : ''}</summary>
    ${sections.map((h) => `<a class="nav-sub" href="#${h.id}">${escape(h.title)}</a>`).join('')}
  </details>`;
  })
  .join('');
const articles = pages
  .map(
    (c) =>
      `<article class="chapter" id="${c.id}" data-title="${escape(c.title)}" data-file="${escape(c.file || 'README.md')}" data-category="${c.file ? c.category : guide}">${c.html}</article>`,
  )
  .join('\n');
const template = (filename) => fs.readFile(path.join(dir, filename), 'utf8');
const shell = (await template('index.html')).replace('{{reader}}', await template('reader.html'));
const data = JSON.stringify({
  items,
  categories,
  search,
  sources: Object.fromEntries(notes.map((c) => [c.id, c.markdown])),
}).replaceAll('<', '\\u003c');
const html = shell.replace(/\{\{(.*?)\}\}/g, (_, key) =>
  key.startsWith('icon:') ? icon(key.slice(5)) : { nav, articles, data }[key],
);
const info = {
  source: 'README.md',
  sha256: sourceHash,
  chapters: chapters.length,
  headings: chapters.flatMap((c) => c.headings).length,
  images: imageSources.length,
  notes: notes.length,
  courses: materials.length,
};
await fs.writeFile(path.join(dist, 'index.html'), html);
await fs.writeFile(path.join(dist, 'search.json'), JSON.stringify(search));
await fs.writeFile(path.join(dist, 'build-info.json'), JSON.stringify(info));
await fs.writeFile(path.join(dist, '.nojekyll'), '');
for (const file of [
  'style.css',
  'library.css',
  'app.js',
  'icons.js',
  'writer.js',
  'favicon.svg',
  'assets/desk.webp',
  'vendor/marked.esm.js',
  'vendor/LICENSE.md',
]) {
  await fs.mkdir(path.dirname(path.join(dist, file)), { recursive: true });
  await fs.copyFile(path.join(dir, file), path.join(dist, file));
}
console.log(info);
