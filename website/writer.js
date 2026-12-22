import { marked } from './vendor/marked.esm.js';

const $ = (s) => document.querySelector(s);
const repo = 'https://github.com/Xiaoc7r/JLUCS_Speedrun';
const area = $('#source'),
  select = $('#category'),
  status = $('#draft-status');
const handoff = $('#handoff');
let refresh;

export function openWriter(data, page) {
  const original = page ? data.sources[page.id] : '';
  const key = 'jlu-draft-' + (page?.id || 'new');
  const title = page ? '编辑文章' : '写文章';
  let draft;
  try {
    draft = JSON.parse(localStorage.getItem(key));
  } catch {}
  document.title = title + ' · JLUCS Speedrun';
  $('#writer h1').textContent = title;
  $('#exit').href = page ? '#' + page.id : '#home';
  select.replaceChildren(...data.categories.map((c) => new Option(c, c)));
  select.disabled = !!page;
  select.value = page?.dataset.category || draft?.category || '就业攻略';
  area.value = draft?.text ?? original;
  status.textContent = draft ? '已恢复本机草稿' : '仅本机可见';
  const base = page?.dataset.file;
  $('#reset-draft').onclick = () => {
    if (!confirm('清除当前本机草稿？已发布的文章不受影响。')) return;
    draft = null;
    area.value = original;
    save();
    area.focus();
  };
  const changed = page && draft && draft.original !== original;
  $('#help').textContent = changed
    ? '线上文章已有更新。请先对比原文，避免覆盖新内容。'
    : '草稿保存在当前浏览器。提交前请移除个人隐私，合并到 main 后文章将公开。';
  function filename() {
    const heading = area.value.match(/^# +(.+)$/m)?.[1].trim() || '';
    const name = heading
      .replace(/[^\p{L}\p{N}_-]+/gu, '-')
      .slice(0, 50)
      .replace(/^-+|-+$/g, '');
    return name ? name + '.md' : '';
  }
  function preview() {
    const dark = document.documentElement.dataset.theme === 'dark';
    const renderer = new marked.Renderer();
    renderer.html = ({ text }) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    const html = marked.parse(area.value, { gfm: true, renderer });
    $('#writer iframe').srcdoc =
      `<!doctype html><html lang="zh-CN" data-theme="${dark ? 'dark' : 'light'}">
      <meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline' 'self'; img-src data:;">
      <link rel="stylesheet" href="style.css"><style>body{padding:22px;background:var(--paper)}.chapter h1{font-size:30px}a{pointer-events:none}</style>
      <body class="chapter">${html}</body></html>`;
    $('#publish').disabled = !area.value.trim();
    $('#download').disabled = !area.value.trim();
  }
  function save() {
    try {
      if (area.value === original) localStorage.removeItem(key);
      else
        localStorage.setItem(
          key,
          JSON.stringify({
            text: area.value,
            category: select.value,
            original: draft?.original ?? original,
          }),
        );
      status.textContent = area.value === original ? '未修改' : '已保存到本机';
    } catch {
      status.textContent = '保存失败，请下载备份';
    }
    clearTimeout(refresh);
    refresh = setTimeout(preview, 130);
  }
  area.oninput = select.onchange = save;
  $('#theme').onclick = preview;
  $('#download').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([area.value], { type: 'text/markdown;charset=utf-8' }));
    a.download = base?.split('/').pop() || filename() || 'draft.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('#publish').onclick = async () => {
    const name = filename();
    if (!name || !/^# +\S/m.test(area.value)) {
      status.textContent = '请用 # 标题 设置文章标题';
      area.focus();
      return;
    }
    if (
      !base &&
      Object.keys(data.sources).includes(
        'note-' + encodeURIComponent(name.slice(0, -3)).replaceAll('%', '_'),
      )
    ) {
      status.textContent = '已有同名文件，请更换标题或编辑原文';
      return;
    }
    const file = base || 'library/' + select.value + '/' + name;
    const path = file.split('/').map(encodeURIComponent).join('/');
    const url = page
      ? repo + '/edit/main/' + path
      : repo + '/new/main?filename=' + encodeURIComponent(file);
    $('#file').textContent = file;
    $('#handoff a').href = url;
    $('#handoff button').onclick = () => handoff.close();
    const action = page ? '先核对线上版本，然后全选原文并粘贴替换。' : '在新文件的正文区粘贴全文。';
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(area.value);
        $('#step').textContent = '全文已复制。打开 GitHub，' + action + ' 确认后点击 Commit changes。';
      } catch {
        $('#step').textContent = '浏览器未允许复制。请返回编辑区手动全选复制，再打开 GitHub。' + action;
      }
    };
    $('#copy').onclick = copy;
    handoff.showModal();
    await copy();
  };
  preview();
}
