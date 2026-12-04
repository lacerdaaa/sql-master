const svg = (body: string, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

export const icons = {
  star: (on: boolean) =>
    `<svg viewBox="0 0 24 24" class="${on ? '' : 'off'}" aria-hidden="true"><path fill="currentColor" d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/></svg>`,
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 14),
  play: svg('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  folder: svg('<path d="M3 6h6l2 2h10v11H3z"/>'),
  table: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>'),
  notebook: svg('<path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6z"/><path d="M6 3v18M10 8h6M10 12h6"/>'),
  medal: svg('<circle cx="12" cy="14" r="6"/><path d="M8.5 9L6 3h4l2 4 2-4h4l-2.5 6"/>'),
  reset: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  /** Case folder with a magnifier, drawn flat in the current colour. */
  logo: `<svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 11h11l3 3h18v20H4z"/>
    <path d="M4 17h32"/>
    <circle cx="22" cy="25" r="5"/>
    <path d="M25.6 28.6l4.4 4.4" stroke-linecap="round"/>
    <path d="M9 22h6M9 26h5"/>
  </svg>`,
}

export function starRow(stars: number, total = 3): string {
  return Array.from({ length: total }, (_, i) => icons.star(i < stars)).join('')
}
