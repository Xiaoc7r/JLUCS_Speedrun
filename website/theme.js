const $ = (s) => document.querySelector(s);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const remember = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};
export function setPreview(fn) {
  refreshPreview = fn;
}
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
