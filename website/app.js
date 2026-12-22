document.documentElement.classList.add('js');
const $ = (s) => document.querySelector(s);
const allArticles = [...document.querySelectorAll('.chapter')];
let chapters = [];
const dialog = $('#search-dialog');
let activeChapter = null,
  observer = null,
  searchIndex = null;
let progressFrame = 0,
  navigationFrame = 0;
const searchInput = $('#search-input');
const searchStatus = $('#search-status');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const escapeHTML = (s) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const remember = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};
const mobile = matchMedia('(max-width:780px)');
function syncDrawer() {
  $('#sidebar').inert = mobile.matches && !document.body.classList.contains('menu-open');
}
mobile.addEventListener('change', () => {
  if (!mobile.matches) closeMenu();
  syncDrawer();
});
function closeMenu(restoreFocus = true) {
  const wasOpen = document.body.classList.contains('menu-open');
  document.body.classList.remove('menu-open');
  $('#drawer-close').hidden = true;
  $('#menu').setAttribute('aria-expanded', 'false');
  syncDrawer();
  if (wasOpen && mobile.matches && restoreFocus) $('#menu').focus();
}
function currentHeading(id) {
  document.querySelectorAll('.nav-sub,.page-toc a').forEach((a) => {
    const current = a.hash === '#' + id;
    a.classList.toggle('current', current);
    if (current) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  });
}
function progress() {
  if (!activeChapter) return;
  const rect = activeChapter.getBoundingClientRect();
  const height = activeChapter.scrollHeight - innerHeight + 100;
  const percent =
    height <= 0 ? 100 : Math.max(0, Math.min(100, Math.round(((100 - rect.top) / height) * 100)));
  $('#progress-label').textContent = `已读 ${percent}%`;
  $('#progress-fill').style.width = percent + '%';
}
function scheduleProgress() {
  if (progressFrame) return;
  progressFrame = requestAnimationFrame(() => {
    progressFrame = 0;
    progress();
  });
}
function navigate(moveFocus = false) {
  let id;
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    id = 'intro';
  }
  if (id === 'reading' && activeChapter) {
    $('#reading').focus();
    scrollTo({ top: 0, behavior: 'instant' });
    return;
  }
  if (!route(id)) return;
  const el = document.getElementById(id);
  const target = el?.closest('.chapter') ? el : null;
  const chapter = target?.closest('.chapter') || allArticles[0];
  prepareReader(chapter);
  if (chapter !== activeChapter) {
    activeChapter = chapter;
    allArticles.forEach((c) => (c.hidden = c !== chapter));
    document.querySelectorAll('[data-chapter]').forEach((a) => {
      const selected = a.dataset.chapter === chapter.id;
      a.classList.toggle('active', selected);
      if (selected) {
        a.setAttribute('aria-current', 'page');
        a.closest('details').open = true;
      } else a.removeAttribute('aria-current');
    });
    $('#breadcrumb').textContent = chapter.dataset.title;
    $('#read-time').textContent = `约 ${Math.max(1, Math.ceil(chapter.textContent.length / 450))} 分钟`;
    document.title = `${chapter.dataset.title} · JLUCS Speedrun`;
    const headings = [...chapter.querySelectorAll('h2,h3')];
    $('#toc-links').replaceChildren(
      ...headings.map((h) => {
        const a = document.createElement('a');
        a.href = '#' + h.id;
        a.textContent = h.textContent.replace(/#$/, '');
        return a;
      }),
    );
    const n = chapters.indexOf(chapter);
    $('#page-nav').innerHTML =
      (n > 0
        ? `<a href="#${chapters[n - 1].id}"><small>上一章</small>${escapeHTML(chapters[n - 1].dataset.title)}</a>`
        : '<span></span>') +
      (n < chapters.length - 1
        ? `<a href="#${chapters[n + 1].id}"><small>下一章</small>${escapeHTML(chapters[n + 1].dataset.title)}</a>`
        : '');
    observer?.disconnect();
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) currentHeading(entry.target.id);
      },
      { rootMargin: '-90px 0px -65% 0px', threshold: 0 },
    );
    chapter.querySelectorAll('h2,h3').forEach((h) => observer.observe(h));
  }
  closeMenu(!moveFocus);
  cancelAnimationFrame(navigationFrame);
  navigationFrame = requestAnimationFrame(() => {
    if (moveFocus) {
      const destination = target?.closest('.chapter') ? target : chapter;
      if (!destination.matches('a[href], button, input, [tabindex]')) destination.tabIndex = -1;
      destination.focus({ preventScroll: true });
    }
    if (target && target !== chapter) target.scrollIntoView({ behavior: 'instant', block: 'start' });
    else scrollTo({ top: 0, behavior: 'instant' });
    currentHeading(target?.id || '');
    scheduleProgress();
  });
}
$('#menu').addEventListener('click', () => {
  const open = !document.body.classList.contains('menu-open');
  document.body.classList.toggle('menu-open', open);
  $('#drawer-close').hidden = !open;
  $('#menu').setAttribute('aria-expanded', String(open));
  syncDrawer();
  if (open) $('#sidebar a').focus();
});
$('.skip').addEventListener('click', (e) => {
  e.preventDefault();
  document.querySelector('main:not([hidden])')?.focus();
  scrollTo({ top: 0, behavior: 'instant' });
});
$('#drawer-close').addEventListener('click', () => closeMenu());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dialog.open) closeMenu();
});
const themeButton = $('#theme');
const root = document.documentElement;
let wantsDark = root.dataset.theme === 'dark';
let activeReveal = null;
let refreshPreview = null;

function applyTheme() {
  const theme = wantsDark ? 'dark' : 'light';
  root.dataset.theme = theme;
  themeButton.title = wantsDark ? '切换日间模式' : '切换夜间模式';
  themeButton.setAttribute('aria-pressed', String(wantsDark));
  $('meta[name="theme-color"]').content = wantsDark ? '#1b1b19' : '#faf9f5';
  refreshPreview?.();
}
applyTheme();

themeButton.addEventListener('click', () => {
  // Use the requested state even if the previous snapshot is still pending.
  wantsDark = !wantsDark;
  remember('jlu-theme', wantsDark ? 'dark' : 'light');
  if (activeReveal || !document.startViewTransition || reduceMotion.matches || document.hidden) {
    activeReveal?.cancel();
    applyTheme();
    return;
  }

  const rect = themeButton.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 2;
  root.style.setProperty('--theme-origin', x + 'px ' + y + 'px');
  root.style.setProperty('--theme-radius', radius + 'px');
  root.dataset.themeReveal = '';

  const reveal = (activeReveal = {});
  function cleanup() {
    if (activeReveal !== reveal) return;
    clearTimeout(reveal.timer);
    activeReveal = null;
    delete root.dataset.themeReveal;
    root.style.removeProperty('--theme-origin');
    root.style.removeProperty('--theme-radius');
  }
  try {
    const transition = document.startViewTransition(() => {
      if (activeReveal === reveal) applyTheme();
    });
    reveal.cancel = () => {
      transition.skipTransition();
      cleanup();
    };
    reveal.timer = setTimeout(() => {
      reveal.cancel();
      applyTheme();
    }, 1800);
    transition.ready.catch(() => {});
    transition.finished.then(cleanup, cleanup);
  } catch {
    cleanup();
    applyTheme();
  }
});
$('#back-top').addEventListener('click', (e) => {
  e.preventDefault();
  $('#reading').focus({ preventScroll: true });
  scrollTo({ top: 0, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
});
window.addEventListener('hashchange', () => navigate(true));
window.addEventListener('scroll', scheduleProgress, { passive: true });
window.addEventListener('resize', scheduleProgress);
$('#reading').addEventListener('load', scheduleProgress, true);
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (
    !link ||
    !link.hash ||
    e.defaultPrevented ||
    e.button !== 0 ||
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey ||
    e.altKey
  )
    return;
  if (location.hash === link.hash && link.id !== 'back-top' && !link.classList.contains('skip')) {
    e.preventDefault();
    navigate(true);
  }
});
function openSearch() {
  if (dialog.open) return;
  dialog.showModal();
  searchInput.focus();
  renderSearch();
}
function renderSearch() {
  const q = searchInput.value.trim();
  const results = $('#search-results');
  results.replaceChildren();
  if (!searchIndex) return;
  if (!q) {
    searchStatus.textContent = '输入关键词，搜索章节、文章和课程资料。';
    return;
  }
  const terms = [...new Set(q.toLowerCase().split(/\s+/))];
  const matches = [];
  for (const section of searchIndex) {
    let titleScore = 0;
    let position = Infinity;
    for (const term of terms) {
      const inTitle = section.lowerTitle.includes(term);
      const at = section.lowerText.indexOf(term);
      if (!inTitle && at < 0) break;
      if (inTitle) titleScore++;
      if (at >= 0) position = Math.min(position, at);
      if (term === terms.at(-1)) matches.push({ section, titleScore, position });
    }
  }
  matches.sort((a, b) => b.titleScore - a.titleScore);
  searchStatus.textContent =
    matches.length > 30
      ? `找到 ${matches.length} 个相关小节，显示前 30 个`
      : matches.length
        ? `找到 ${matches.length} 个相关小节`
        : '没有找到相关内容，试试更短的关键词。';
  const fragment = document.createDocumentFragment();
  for (const { section, position } of matches.slice(0, 30)) {
    const a = document.createElement('a');
    a.className = 'search-result';
    a.href = section.href || '#' + section.id;
    const strong = document.createElement('strong');
    strong.textContent = section.title;
    const p = document.createElement('p');
    const start = Number.isFinite(position) ? Math.max(0, position - 32) : 0;
    p.textContent =
      (start ? '…' : '') +
      section.text.slice(start, start + 130) +
      (start + 130 < section.text.length ? '…' : '');
    a.append(strong, p);
    a.addEventListener('click', () => dialog.close());
    fragment.append(a);
  }
  results.append(fragment);
}
$('#search-open').addEventListener('click', openSearch);
$('#search-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  }
});
$('#search-input').addEventListener('input', renderSearch);
$('#search-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
    const first = $('.search-result');
    if (first) {
      e.preventDefault();
      first.click();
    }
  }
});
document.addEventListener('keydown', (e) => {
  if (!e.isComposing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (!$('#library').hidden) {
      query.focus();
      query.select();
    } else if ($('#writer').hidden && !dialog.open) openSearch();
  }
});

import { icon } from './icons.js';
import { openWriter } from './writer.js';
const data = JSON.parse($('#catalog').textContent);
const { items, categories, search } = data;
const read = (key, fallback) => {
  try {
    return localStorage.getItem('jlu-' + key) || fallback;
  } catch {
    return fallback;
  }
};
const query = $('#query');
const symbols = ['book', 'code', 'layers', 'file', 'cap'];
let saved = new Set();
try {
  saved = new Set(JSON.parse(read('saved', '[]')));
} catch {}
let layout = read('layout', 'grid') === 'list' ? 'list' : 'grid';
let category = '',
  term = '',
  favorites = false,
  notice;
const byId = new Map(items.map((i) => [i.id, i]));
searchIndex = search.map((s) => ({
  ...s,
  lowerTitle: s.title.toLowerCase(),
  lowerText: s.text.toLowerCase(),
}));

function toast(message) {
  $('#toast').textContent = message;
  clearTimeout(notice);
  notice = setTimeout(() => ($('#toast').textContent = ''), 2200);
}
function toggle(id) {
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  const serialized = JSON.stringify([...saved]);
  remember('jlu-saved', serialized);
  toast(
    read('saved', '') !== serialized
      ? '浏览器限制了保存，仅本次有效'
      : saved.has(id)
        ? '已加入我的收藏'
        : '已取消收藏',
  );
}
function setSaved(button, id) {
  const value = saved.has(id);
  button.setAttribute('aria-pressed', value);
  button.title = value ? '取消收藏' : '收藏';
  button.setAttribute('aria-label', button.title + ' ' + byId.get(id).title);
}
function prepareReader(chapter) {
  chapters = allArticles.filter((c) =>
    chapter.dataset.file === 'README.md'
      ? c.dataset.file === 'README.md'
      : c.dataset.file !== 'README.md' && c.dataset.category === chapter.dataset.category,
  );
  for (const link of document.querySelectorAll('[data-chapter]')) {
    link.closest('details').hidden = !chapters.some((c) => c.id === link.dataset.chapter);
  }
  const edit = $('#edit');
  const note = chapter.dataset.file !== 'README.md';
  edit.href = note
    ? '#edit-' + chapter.id
    : 'https://github.com/Xiaoc7r/JLUCS_Speedrun/edit/main/README.md';
  edit.target = note ? '_self' : '_blank';
  edit.textContent = note ? '编辑这篇文章' : '在 GitHub 上编辑原文';
  $('#edit-top').href = edit.href;
  $('#edit-top').target = edit.target;
  $('#edit-top').title = edit.textContent;
  if (!note && chapter !== activeChapter) $('#sidebar').scrollTop = 0;
  setSaved($('#save-page'), chapter.id);
}
$('#save-page').onclick = () => {
  toggle(activeChapter.id);
  setSaved($('#save-page'), activeChapter.id);
};
function route(id) {
  const editing = id.startsWith('edit-') && Object.hasOwn(data.sources, id.slice(5));
  const writing = id === 'write' || editing;
  const home = !id || ['home', 'saved'].includes(id);
  document.body.dataset.page = home ? 'home' : writing ? 'write' : 'read';
  $('#library').hidden = !home;
  $('#writer').hidden = !writing;
  $('.layout').hidden = home || writing;
  const section = home
    ? id === 'saved'
      ? 'saved'
      : 'home'
    : writing
      ? 'write'
      : document.getElementById(id)?.closest('.chapter')?.dataset.file === 'README.md'
        ? 'intro'
        : 'home';
  for (const link of document.querySelectorAll('.primary a')) {
    if (link.hash === '#' + section) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (!writing) refreshPreview = null;
  if (!home && !writing) return true;
  cancelAnimationFrame(navigationFrame);
  observer?.disconnect();
  closeMenu(false);
  activeChapter = null;
  scrollTo({ top: 0, behavior: 'instant' });
  if (writing) {
    refreshPreview = openWriter(data, editing ? document.getElementById(id.slice(5)) : null);
    return false;
  }
  if (favorites !== (id === 'saved')) {
    category = '';
    term = '';
    query.value = '';
  }
  favorites = id === 'saved';
  document.title = (favorites ? '我的收藏' : '吉大计算机求职知识库') + ' · JLUCS Speedrun';
  $('.hero h1').innerHTML = favorites ? '我的收藏' : '吉大计算机<span>求职知识库</span>';
  $('.hero p').textContent = favorites
    ? '收藏保存在当前浏览器，点击书签可以取消收藏。'
    : '从第一门专业课到第一份 Offer，写给吉大学弟学妹的就业指南。';
  query.placeholder = favorites ? '在收藏里搜索…' : '搜索攻略、项目、八股和课程资料…';
  render();
  return false;
}
function resultRows(terms) {
  const base = items.filter(
    (c) =>
      (!favorites || saved.has(c.id)) &&
      (!category || c.category === category) &&
      (!term || c.term === term),
  );
  if (!terms.length) return base;
  const result = [];
  for (const c of base) {
    const label = [c.title, c.meta, c.category, c.text].join(' ').toLowerCase();
    const matches = (s) => terms.every((t) => s.includes(t));
    if (matches(label)) {
      result.push({ ...c, rank: terms.some((t) => c.title.toLowerCase().includes(t)) ? 0 : 1 });
      if (c.href) continue;
    }
    for (const section of searchIndex) {
      if (
        section.chapter !== c.id ||
        !matches(section.lowerTitle + ' ' + section.lowerText + ' ' + c.category)
      )
        continue;
      if (section.id === c.id && matches(label)) continue;
      const at = Math.max(0, section.lowerText.indexOf(terms[0]) - 18);
      result.push({
        ...c,
        anchor: section.id,
        title: section.title,
        text: (at ? '…' : '') + section.text.slice(at, at + 100),
        rank: matches(section.lowerTitle) ? 0 : 2,
      });
    }
  }
  return result.sort((a, b) => a.rank - b.rank);
}
function render() {
  const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = resultRows(terms);
  for (const btn of document.querySelectorAll('[data-view]'))
    btn.setAttribute('aria-pressed', btn.dataset.view === layout);
  for (const btn of document.querySelectorAll('[data-category-filter]'))
    btn.setAttribute('aria-pressed', btn.dataset.categoryFilter === category);
  $('#terms').hidden = category !== '课程资料';
  for (const btn of document.querySelectorAll('[data-term]'))
    btn.setAttribute('aria-pressed', btn.dataset.term === term);
  $('#count').textContent = terms.length ? '找到 ' + rows.length + ' 条结果' : '';
  const results = $('#results');
  results.className = layout;
  results.replaceChildren();
  if (!rows.length) {
    const empty = favorites && !saved.size;
    results.innerHTML = `<div class="empty">${icon(empty ? 'save' : 'search')}<h2>${empty ? '还没有收藏' : '没有找到相关内容'}</h2>${empty ? '<a href="#home">去知识库看看</a>' : '<button>清空搜索和筛选</button>'}</div>`;
    if (!empty)
      results.querySelector('button').onclick = () => {
        category = '';
        term = '';
        query.value = '';
        render();
        query.focus();
      };
    return;
  }
  for (const row of rows) {
    const index = categories.indexOf(row.category);
    const card = document.createElement('article');
    card.className = 'entry tone' + index;
    const href = row.href || '#' + (row.anchor || row.id);
    card.innerHTML = `<a class="item-link" href="${escapeHTML(href)}" ${row.href ? 'target="_blank" rel="noopener"' : ''}>
      <div class="kind"><span>${icon(symbols[index])}</span>${row.category}</div>
      <h2>${escapeHTML(row.title)}</h2>
      <p>${escapeHTML(row.text)}</p>
      <div class="meta">${escapeHTML(row.meta)}${icon(row.href ? 'out' : 'arrow')}</div>
    </a><button class="icon-button save">${icon('save')}</button>`;
    const save = card.querySelector('.save');
    setSaved(save, row.id);
    save.onclick = () => {
      toggle(row.id);
      if (favorites) render();
      else
        for (const peer of results.querySelectorAll('.save'))
          if (peer.dataset.id === row.id) setSaved(peer, row.id);
    };
    save.dataset.id = row.id;
    results.append(card);
  }
}
for (const name of ['', ...categories]) {
  const b = document.createElement('button');
  b.dataset.categoryFilter = name;
  b.textContent = name || '全部内容';
  b.onclick = () => {
    category = name;
    term = '';
    render();
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  $('#filters').append(b);
}
for (const name of ['', ...new Set(items.map((i) => i.term).filter(Boolean))]) {
  const b = document.createElement('button');
  b.dataset.term = name;
  b.textContent = name || '全部学期';
  b.onclick = () => {
    term = name;
    render();
  };
  $('#terms').append(b);
}
for (const b of document.querySelectorAll('[data-view]'))
  b.onclick = () => {
    layout = b.dataset.view;
    remember('jlu-layout', layout);
    render();
  };
const size = $('#size');
size.value = read('size', '16');
size.oninput = () => {
  $('#reading').style.setProperty('--reader-size', size.value + 'px');
  size.title = '正文 ' + size.value + ' px';
  remember('jlu-size', size.value);
  scheduleProgress();
};
size.oninput();
query.oninput = render;
query.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.isComposing) $('#results .item-link')?.click();
  if (e.key === 'Escape') {
    query.value = '';
    render();
  }
};
$('#to-top').onclick = (e) => {
  e.preventDefault();
  scrollTo({ top: 0 });
};
for (const link of document.querySelectorAll('.brand,.primary a[href="#home"]'))
  link.addEventListener('click', () => {
    category = '';
    term = '';
    query.value = '';
  });
navigate();
