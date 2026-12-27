import { icon } from './icons.js';
import { setPreview } from './theme.js';
import { openWriter } from './writer.js';

const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const data = JSON.parse($('#catalog').textContent);
const { items, materials, related } = data;
const byId = new Map([...items, ...materials].map((i) => [i.id, i]));
const esc = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const text = (h) => h.textContent.replace(/#$/, '').trim();
const get = (name, fallback) => {
  try {
    return localStorage.getItem('jlu-' + name) ?? fallback;
  } catch {
    return fallback;
  }
};
const put = (name, value) => {
  try {
    localStorage.setItem('jlu-' + name, value);
    return true;
  } catch {
    return false;
  }
};
const narrow = matchMedia('(max-width:1100px)');
function moveSize() {
  const slider = $('.size');
  if (narrow.matches) $('.sidebar-footer').before(slider);
  else $('#quick').before(slider);
}
narrow.addEventListener('change', moveSize);
moveSize();
const mobile = matchMedia('(max-width: 900px)');
const sidebar = $('#sidebar'),
  dialog = $('#search-dialog'),
  input = $('#search-input');
let current,
  headings = [],
  term = '',
  toastTimer,
  progressFrame,
  navFrame;
let saved = new Set();
try {
  saved = new Set(JSON.parse(get('saved', '[]')).filter((id) => byId.has(id)));
} catch {}
function notify(s) {
  clearTimeout(toastTimer);
  $('#toast').textContent = s;
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 1800);
}
function drawer(open) {
  const show = open && mobile.matches;
  $('#drawer-close').hidden = !show;
  $('#menu').setAttribute('aria-expanded', show);
  sidebar.inert = mobile.matches && !show;
  document.body.classList.toggle('menu-open', show);
  if (show) sidebar.querySelector('a.active,summary').focus({ preventScroll: true });
}
mobile.addEventListener('change', () => drawer(false));
$('#menu').onclick = () => drawer($('#drawer-close').hidden);
$('#drawer-close').onclick = () => {
  drawer(false);
  $('#menu').focus();
};
function toggleSaved(id) {
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  const ok = put('saved', JSON.stringify([...saved]));
  notify(!ok ? '浏览器限制了保存，仅本次有效' : saved.has(id) ? '已加入我的收藏' : '已取消收藏');
  if (current.id === 'saved') renderSaved();
  updateSaved();
}
function updateSaved() {
  for (const b of all('[data-save]')) {
    const id = b.dataset.save;
    const active = saved.has(id);
    b.setAttribute('aria-pressed', active);
    b.title = active ? '取消收藏' : '收藏';
    b.setAttribute('aria-label', b.title + ' ' + (byId.get(id)?.title || ''));
    b.onclick = () => toggleSaved(id);
  }
}
function makeRow(c) {
  const course = !!c.href;
  return `<div class="resource"><a href="${c.href || '#' + c.id}" ${course ? 'target="_blank" rel="noopener"' : ''}>
    <strong>${esc(c.title)} ${course ? icon('out') : ''}</strong>
    <span>${esc(c.text || c.group)}</span></a>${c.pta ? `<a class="pta" href="${c.pta}" target="_blank" rel="noopener">PTA 题解 ${icon('out')}</a>` : ''}<button class="icon-button" data-save="${esc(c.id)}">${icon('save')}</button></div>`;
}
function renderSaved() {
  $('#saved div').innerHTML =
    [...saved]
      .reverse()
      .map((id) => makeRow(byId.get(id)))
      .join('') || '<p>点击文章或课程旁的书签，方便下次回来接着看。</p><a href="#intro">开始阅读</a>';
}
function renderCourses() {
  const words = $('#course-query').value.trim().toLowerCase().split(/\s+/);
  const rows = materials.filter(
    (c) =>
      (!term || c.term === term) &&
      words.every((w) => (c.title + c.meta + c.text).toLowerCase().includes(w)),
  );
  $('#course-count').textContent = rows.length
    ? '共 ' + rows.length + ' 门课程'
    : '没找到课程，试试其他关键词或学期。';
  $('#course-list').innerHTML = [...new Set(rows.map((c) => c.term))]
    .map(
      (t) =>
        `<h2 id="term-${t}">${t}</h2>` +
        rows
          .filter((c) => c.term === t)
          .map(makeRow)
          .join(''),
    )
    .join('');
  if (current?.id === 'courses') makeToc();
  updateSaved();
}
$('#course-query').oninput = renderCourses;
for (const b of all('[data-term]'))
  b.onclick = () => {
    term = b.dataset.term;
    for (const choice of all('[data-term]')) choice.setAttribute('aria-pressed', choice === b);
    renderCourses();
  };
function makeToc() {
  headings = [...current.querySelectorAll('h2,h3')].filter(
    (h) => h.id && !h.matches('.question h3') && !(h.matches('h2') && current.id.startsWith('part-')),
  );
  if (current.id === 'intro') headings.unshift(current.querySelector('h1'));
  const links = headings
    .map(
      (h) =>
        `<a href="#${h.id}">${esc(h === headings[0] && current.id === 'intro' ? '关于这个项目' : text(h))}</a>`,
    )
    .join('');
  $('#toc-links').innerHTML = $('#local nav').innerHTML = links;
  $('#local').open = false;
  $('#local').hidden = $('.toc-title').hidden = !links;
  scheduleProgress();
}
function scheduleProgress() {
  if (progressFrame) return;
  progressFrame = requestAnimationFrame(() => {
    progressFrame = 0;
    if (!current) return;
    const top = current.getBoundingClientRect().top;
    const percent = Math.max(
      0,
      Math.min(
        100,
        Math.round((100 * (100 - top)) / Math.max(1, current.offsetHeight - innerHeight + 100)),
      ),
    );
    $('#progress-label').textContent = '已读 ' + percent + '%';
    $('#progress-fill').style.width = percent + '%';
    const active =
      headings.filter((h) => h.getBoundingClientRect().top <= innerHeight * 0.27).at(-1) || headings[0];
    for (const a of all('.nav-sub,#toc-links a,#local a')) {
      const on = decodeURI(a.hash.slice(1)) === active?.id;
      if (on) {
        if (!a.hasAttribute('aria-current') && a.parentElement.id === 'toc-links') {
          const pane = a.parentElement;
          const box = a.getBoundingClientRect();
          const bounds = pane.getBoundingClientRect();
          if (box.top < bounds.top || box.bottom > bounds.bottom)
            pane.scrollTop += box.top - bounds.top - pane.clientHeight / 3;
        }
        a.setAttribute('aria-current', 'location');
      } else a.removeAttribute('aria-current');
    }
  });
}
for (const name of ['scroll', 'resize'])
  window.addEventListener(name, scheduleProgress, { passive: true });
$('#reading').addEventListener('load', scheduleProgress, true);
const size = $('#size');
size.value = get('size', '16');
size.oninput = () => {
  $('#reading').style.setProperty('--reader-size', size.value + 'px');
  size.title = size.value + ' px';
  put('size', size.value);
  scheduleProgress();
};
size.oninput();
function updateNavigation(page) {
  let selected;
  for (const a of all('.nav-main')) {
    const active = a.hash === '#' + page.id;
    a.classList.toggle('active', active);
    if (active) {
      selected = a;
      a.setAttribute('aria-current', 'page');
      for (let d = a.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    } else a.removeAttribute('aria-current');
  }
  if (selected) {
    const pos = selected.getBoundingClientRect();
    if (page.id === 'intro') sidebar.scrollTop = 0;
    else if (pos.top < 80 || pos.bottom > innerHeight - 70) sidebar.scrollTop += pos.top - 155;
  }
  const group = page.id === 'intro' ? '本科就业指南' : page.group;
  for (const a of all('.primary a')) {
    const dest = a.hash.slice(1);
    const on =
      dest === 'intro'
        ? group === '本科就业指南'
        : page.id === 'courses' || dest === 'courses'
          ? page.id === dest
          : byId.get(dest)?.group === group;
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}
function renderRelated(id) {
  const links = (related[id] || [])
    .map((target) => {
      const name = byId.get(target)?.title || text(document.getElementById(target));
      return `<a href="#${target}">${esc(name)}${icon('arrow')}</a>`;
    })
    .join('');
  $('#related').innerHTML = $('#quick').innerHTML = links ? '<strong>延伸阅读</strong>' + links : '';
  const n = items.findIndex((i) => i.id === id);
  const link = (p, label) =>
    p ? `<a href="#${p.id}"><small>${label}</small>${esc(p.title)}</a>` : '<span></span>';
  $('#page-nav').innerHTML = n < 0 ? '' : link(items[n - 1], '上一篇') + link(items[n + 1], '下一篇');
}
function updateExpand(article) {
  const b = article.querySelector('.expand');
  if (!b) return;
  const expanded = !article.querySelector('.question:not([open])');
  b.textContent = expanded ? '收起全部答案' : '展开全部答案';
  b.setAttribute('aria-expanded', expanded);
}
for (const q of all('details.question'))
  q.ontoggle = () => {
    updateExpand(q.closest('article'));
    scheduleProgress();
  };
for (const btn of all('.expand'))
  btn.onclick = () => {
    const expand = btn.getAttribute('aria-expanded') !== 'true';
    for (const d of current.querySelectorAll('.question')) d.open = expand;
    updateExpand(current);
  };
function navigate(focus = false) {
  let id;
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {}
  if (!id || id === 'home' || id === 'reading') id = 'intro';
  if (id === 's-4-8') id = 's-4-7';
  if (id.startsWith('term-')) {
    if (!document.getElementById(id)) {
      $('#course-query').value = '';
      term = '';
      for (const b of all('[data-term]')) b.setAttribute('aria-pressed', !b.dataset.term);
      renderCourses();
    }
  }
  const edit = id.startsWith('edit-') && Object.hasOwn(data.sources, id.slice(5));
  const writing = edit || id === 'write';
  if (dialog.open) dialog.close();
  drawer(false);
  cancelAnimationFrame(navFrame);
  $('#local').open = false;
  document.body.classList.toggle('writing', writing);
  $('.layout').hidden = $('#menu').hidden = writing;
  $('#writer').hidden = !writing;
  if (writing) {
    for (const a of all('.primary a')) a.removeAttribute('aria-current');
    current = null;
    setPreview(openWriter(data, edit ? document.getElementById(id.slice(5)) : null));
    scrollTo({ top: 0, behavior: 'instant' });
    return;
  }
  setPreview(null);
  const target = document.getElementById(id);
  const savedView = id === 'saved';
  const article = savedView ? $('#saved') : target?.closest('.chapter') || $('#intro');
  const page = byId.get(article.id) || { title: '我的收藏', id: 'saved', group: '个人' };
  if (article !== current) {
    current = article;
    for (const a of all('.chapter,#saved')) a.hidden = a !== current;
    if (savedView) renderSaved();
    document.title = page.title + ' · JLUCS Speedrun';
    updateNavigation(page);
    renderRelated(page.id);
    makeToc();
    $('#breadcrumb').textContent = page.group + '  /  ' + page.title;
    $('#read-time').textContent =
      savedView || page.id === 'courses'
        ? ''
        : '约 ' + Math.max(1, Math.ceil(article.textContent.length / 450)) + ' 分钟';
    $('#save-page').hidden = savedView;
    $('#save-page').dataset.save = page.id;
    updateSaved();
    const link = $('#edit'),
      note = !!data.sources[page.id];
    link.hidden = savedView;
    link.href = note
      ? '#edit-' + page.id
      : 'https://github.com/Xiaoc7r/JLUCS_Speedrun/edit/main/' +
        (page.id === 'courses' ? 'website/catalog.mjs' : 'README.md');
    link.target = note ? '_self' : '_blank';
  }
  const destination = target && article.contains(target) ? target : article;
  const q = destination.closest('.question');
  if (q) q.open = true;
  navFrame = requestAnimationFrame(() => {
    if (focus) {
      destination.tabIndex = -1;
      destination.focus({ preventScroll: true });
    }
    if (destination === article) scrollTo({ top: 0, behavior: 'instant' });
    else destination.scrollIntoView({ block: 'start', behavior: 'instant' });
    scheduleProgress();
  });
}
window.addEventListener('hashchange', () => navigate(true));
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0)
    return;
  if (a.hash === location.hash) {
    e.preventDefault();
    navigate(true);
  }
});
$('#back-top').onclick = (e) => {
  e.preventDefault();
  scrollTo({ top: 0 });
};
$('#copy-link').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    notify('链接已复制');
  } catch {
    notify('请复制地址栏中的链接');
  }
};
$('.skip').onclick = (e) => {
  e.preventDefault();
  ($('#writer').hidden ? $('#reading') : $('#writer')).focus();
};
let index, loading;
async function openSearch() {
  if (dialog.open) return;
  dialog.showModal();
  input.focus();
  input.select();
  if (!index) {
    $('#search-status').textContent = '正在加载索引…';
    try {
      loading ??= fetch('./search.json', { signal: AbortSignal.timeout(10000) }).then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      });
      index = await loading;
    } catch {
      loading = null;
      $('#search-status').textContent = '加载失败，关闭后重试。';
      return;
    }
  }
  renderSearch();
}
function renderSearch() {
  if (!index) return;
  const q = input.value.trim().toLowerCase();
  const terms = q.split(/\s+/);
  const matches = [];
  for (const s of index) {
    const section = [byId.get(s.chapter)?.title || s.meta, s.topic].filter(Boolean).join(' · ');
    const title = s.title.toLowerCase();
    const body = s.text.toLowerCase();
    const full = title + ' ' + body + ' ' + section.toLowerCase();
    if (terms.every((w) => full.includes(w)))
      matches.push({
        s,
        section,
        rank: title === q ? 0 : title.includes(q) ? 1 : body.includes(q) ? 2 : 3,
      });
  }
  matches.sort((a, b) => a.rank - b.rank);
  $('#search-status').textContent = !q
    ? '输入关键词，搜索正文、题目和课程。'
    : matches.length
      ? '找到 ' + matches.length + ' 条结果'
      : '没找到，换个关键词试试。';
  $('#search-results').innerHTML = !q
    ? ''
    : matches
        .map(({ s, section }) => {
          const n = Math.max(0, s.text.toLowerCase().indexOf(terms[0]) - 25);
          return `<a class="search-result" href="${s.href || '#' + s.id}"><small>${esc(section)}</small><strong>${esc(s.title)}</strong><p>${esc(s.text.slice(n, n + 96))}</p></a>`;
        })
        .join('');
}
$('#search-open').onclick = openSearch;
$('#search-close').onclick = () => dialog.close();
input.oninput = renderSearch;
input.onkeydown = async (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    const query = input.value;
    if (!index && loading) await loading.catch(() => {});
    if (dialog.open && input.value === query) $('.search-result')?.click();
  }
};
dialog.onclick = (e) => {
  if (e.target === dialog || e.target.closest('.search-result')) dialog.close();
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dialog.open && !$('#drawer-close').hidden) $('#drawer-close').click();
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !e.isComposing && !$('#handoff').open) {
    e.preventDefault();
    openSearch();
  }
});
let openedForPrint = [];
window.addEventListener('beforeprint', () => {
  openedForPrint = all('.chapter:not([hidden]) details:not([open])');
  openedForPrint.forEach((d) => (d.open = true));
});
window.addEventListener('afterprint', () => openedForPrint.forEach((d) => (d.open = false)));
renderCourses();
navigate();
