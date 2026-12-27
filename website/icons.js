export const icon = (name) => {
  const paths = {
    ...extra,
    book: '<path d="M4 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-3H4z"/><path d="M20 4h-4a3 3 0 0 0-3 3v14a4 4 0 0 1 4-3h3z"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    appearance:
      '<path d="M12 8a2.83 2.83 0 0 0 4 4 4 4 0 1 1-4-4ZM12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m-14.2 0 1.4-1.4M17.7 6.3l1.4-1.4"/>',
    github:
      '<path d="M9 19c-4 1-4-2-6-2m12 5v-4a3 3 0 0 0-1-2c3 0 6-1 6-5a4 4 0 0 0-1-3 4 4 0 0 0 0-4s-1 0-4 2a13 13 0 0 0-6 0C6 4 5 4 5 4a4 4 0 0 0 0 4 4 4 0 0 0-1 3c0 4 3 5 6 5a3 3 0 0 0-1 2v4"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
};
const extra = {
  case: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12q9 4 18 0M12 12v4"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="M12 20V4m-7 7 7-7 7 7"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  pen: '<path d="m15 5 4 4M4 20l4-1L21 6l-3-3L5 16z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2"/>',
  save: '<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',
  left: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  arrow: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  out: '<path d="M5 19 19 5M6 5h13v13"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list: '<path d="M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5"/>',
  code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 3l-4 18"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
  file: '<path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h5"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5Zm4 3v5q6 5 12 0v-5m4-3v7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
