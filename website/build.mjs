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
// The reader generates its own IDs on the numbered headings.
let markdown = source.replace(/^\uFEFF/, '').replace(/<a id="s-\d+-\d+"><\/a>/g, '');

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
  {
    id: 'intro',
    title: '关于这个项目',
    markdown: intro.replace(/^# JLUCS_Speedrun\s*/, '# 吉大计算机本科就业指南\n\n'),
  },
  ...matches.map((m, i) => ({
    id: i < matches.length - 1 ? `part-${i + 1}` : 'afterword',
    title: clean(m[1]),
    markdown: `## ${m[1]}\n\n${m[2]}`,
  })),
];

import { icon } from './icons.js';
import { guide, categories, courses, groups, related, seeAlso, tech, course } from './catalog.mjs';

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

const pages = [];
const lookup = new Map([...chapters, ...notes].map((p) => [p.id, p]));
const terms = [...new Set(materials.map((m) => m.term))];
lookup.set('courses', {
  id: 'courses',
  title: '吉大课程资料',
  markdown: '# 吉大课程资料\n\n按学期查找实验、课件和复习资料。课程名称链接到 GitHub 原目录。',
});
const nav = [];
const ids = new Set(lookup.keys());
const search = [];
const pta = materials.find((c) => c.id === 'course-2024-大二上-数据结构');
if (pta) pta.pta = pta.href + '/' + encodeURIComponent('2024大二上数据结构PTA');

const plain = (html) =>
  clean(html.replace(/<a class="heading-anchor".*?<\/a>/g, '').replace(/<[^>]+>/g, ' ')).replace(
    /\s+/g,
    ' ',
  );
for (const [label, symbol, slugs, folder] of groups) {
  const section = slugs.map((slug) => lookup.get(slug) || lookup.get('note-' + slug));
  for (const n of notes) {
    if (
      (n.category === folder || (folder === '工具与资源' && n.category === course)) &&
      !section.includes(n)
    )
      section.push(n);
  }
  const links = [];
  for (const page of section) {
    if (!page || pages.includes(page)) throw Error('Check navigation for ' + label);
    page.group = label;
    page.category ??= guide;
    pages.push(page);
    const renderer = new marked.Renderer();
    const quiz = page.category === tech;
    const project = page.category === '项目实战';
    const questionDepth = quiz ? 2 : project ? 3 : 0;
    let count = 0;
    page.headings = [];
    renderer.heading = ({ tokens, depth }) => {
      const text = marked.Parser.parseInline(tokens);
      const title = clean(text);
      const number = !page.file && title.match(/^(\d+\.\d+)\b/);
      const id = number ? 's-' + number[1].replace('.', '-') : page.id + '-h-' + ++count;
      if (ids.has(id)) throw Error('Duplicate heading: ' + id);
      ids.add(id);
      page.headings.push({ id, title, depth });
      const anchor =
        depth === questionDepth
          ? ''
          : `<a class="heading-anchor" href="#${id}" aria-label="链接到此节">#</a>`;
      return `<h${depth} id="${id}">${text}${anchor}</h${depth}>\n`;
    };
    page.html = marked
      .parse(page.markdown, { renderer, gfm: true })
      .replace(/<img(?=\s)/g, '<img loading="lazy" decoding="async"')
      .replace(/<a href="https?:\/\/[^"]+"/g, '$& target="_blank" rel="noopener noreferrer"');
    if (page.id === 'intro')
      page.html = page.html.replace(
        '>https://github.com/Xiaoc7r/JLUCS_Speedrun</a>',
        '>在 GitHub 上查看原文 ' + icon('out') + '</a>',
      );
    const sectionDepth = page.file || page.id === 'intro' ? 2 : 3;
    const sections = page.headings.filter((h) => h.depth === sectionDepth);
    // Keep project topics in the outline, but index every follow-up independently.
    const boundary = project ? /(?=<h[23] id=")/ : sectionDepth === 2 ? /(?=<h2 id=")/ : /(?=<h3 id=")/;
    const parts = page.html.split(boundary);
    const headingsById = new Map(page.headings.map((h) => [h.id, h]));
    const headingOf = (part) => headingsById.get(part.match(/^<h[23] id="([^"]+)"/)?.[1]);
    let topic;
    for (const part of parts) {
      const heading = headingOf(part);
      if (project && heading?.depth === 2) topic = heading.title;
      const text = plain(part);
      if (text)
        search.push({
          chapter: page.id,
          id: heading?.id || page.id,
          title: heading?.title || page.title,
          topic: heading?.depth === 3 ? topic : undefined,
          text,
        });
    }
    if (!page.file && sections.length) {
      page.html = parts
        .map((part) => {
          const heading = sections.find((h) => part.startsWith('<h3 id="' + h.id + '"'));
          const peers = seeAlso[heading?.id];
          if (!peers) return part;
          return (
            part +
            '<nav class="see-also" aria-label="本节延伸阅读">' +
            icon('link') +
            peers
              .map((id) => '<a href="#' + id + '">' + escape(lookup.get(id).title) + '</a>')
              .join('') +
            '</nav>'
          );
        })
        .join('');
    }
    if (questionDepth && page.headings.some((h) => h.depth === questionDepth)) {
      let first = true;
      page.html = parts
        .map((part, index) => {
          if (!index) return part + '<button class="expand" aria-expanded="false">展开全部答案</button>';
          const heading = headingOf(part);
          if (heading?.depth !== questionDepth) return part;
          const cut = part.indexOf(`</h${questionDepth}>`) + 5;
          const open = first && quiz ? ' open' : '';
          first = false;
          return `<details class="question"${open}><summary>${part.slice(0, cut)}${icon('down')}</summary><div>${part.slice(cut)}<a class="question-link" href="#${heading.id}">${icon('link')} 链接到这一题</a></div></details>`;
        })
        .join('');
    }
    if (page.id === 'courses') {
      page.html += `<label class="course-search">${icon('search')}<input type="search" id="course-query" placeholder="搜索课名、PTA、实验…" aria-label="搜索课程"></label>
        <div id="terms">${['', ...terms].map((term) => `<button data-term="${term}" aria-pressed="${!term}">${term || '全部学期'}</button>`).join('')}</div>
        <div id="course-count" role="status"></div><div id="course-list"></div>`;
    }
    const title =
      page.id === 'courses'
        ? '吉大课程资料'
        : page.id === 'note-tools'
          ? '简历工坊与学习资源'
          : page.title.replace(/^(\d+)\.\s*/, '$1. ');
    const link = `<a class="nav-main" href="#${page.id}">${escape(title)}</a>`;
    if (!page.file && page.id.startsWith('part-')) {
      links.push(
        `<details class="branch"><summary>${link}${icon('down')}</summary>${sections.map((h) => `<a class="nav-sub" href="#${h.id}">${escape(h.title)}</a>`).join('')}</details>`,
      );
    } else links.push(link);
  }
  nav.push(
    `<details class="group" open><summary>${icon(symbol)}${label}${icon('down')}</summary>${links.join('')}</details>`,
  );
}
if (pages.length !== lookup.size) throw Error('Unlisted article');
const items = pages.map(({ id, title, category, group }) => ({ id, title, category, group }));
search.push(...materials);
const articles = pages
  .map(
    (p) =>
      `<article class="chapter" id="${p.id}" data-file="${escape(p.file || 'README.md')}" data-category="${p.category}"${p.id === 'intro' ? '' : ' hidden'}>${p.html}</article>`,
  )
  .join('\n');
const template = (f) => fs.readFile(path.join(dir, f), 'utf8');
const shell = (await template('index.html')).replace('{{reader}}', await template('reader.html'));
const data = JSON.stringify({
  items,
  materials,
  categories,
  related,
  sources: Object.fromEntries(notes.map((c) => [c.id, c.markdown])),
}).replaceAll('<', '\\u003c');
const html = shell.replace(/\{\{(.*?)\}\}/g, (_, key) =>
  key.startsWith('icon:') ? icon(key.slice(5)) : { nav: nav.join(''), articles, data }[key],
);
const info = {
  source: 'README.md',
  sha256: sourceHash,
  chapters: chapters.length,
  headings: chapters.flatMap((c) => c.headings).length,
  images: imageSources.length,
  notes: notes.length,
  courses: materials.length,
  topics: notes.filter((n) => n.category === tech).length,
  projectQuestions: notes
    .filter((n) => n.category === '项目实战')
    .flatMap((n) => n.headings.filter((h) => h.depth === 3)).length,
  questions: notes
    .filter((n) => n.category === tech)
    .flatMap((n) => n.headings.filter((h) => h.depth === 2)).length,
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
  'theme.js',
  'writer.js',
  'favicon.svg',
  'vendor/marked.esm.js',
  'vendor/LICENSE.md',
]) {
  await fs.mkdir(path.dirname(path.join(dist, file)), { recursive: true });
  await fs.copyFile(path.join(dir, file), path.join(dist, file));
}
console.log(info);
