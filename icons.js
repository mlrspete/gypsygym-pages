const paths = {
  calendar: 'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM8 3v4m8-4v4M3 10h18',
  edit: 'm4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1zM14 5l5 5',
  undo: 'M9 5 3 11l6 6M4 11h10q7 0 7 8',
  history: 'M3 10a9 9 0 1 1 1.3 7M3 4v6h6m3-3v6l3 2',
  down: 'm6 9 6 6 6-6',
  check: 'm4 12 5 5L20 6',
  saved: 'M7 3h8l5 5v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm6 0v6h6M8 14l2.5 2.5L16 11',
  arrow: 'M12 20V4m-7 7 7-7 7 7',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M6 18 18 6',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Zm-13-3a3 3 0 1 1 4.5 2.6Q12 12.5 12 14m0 3h.01',
  list: 'M9 6H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-4M9 3h5v5H9zm-1 9h7m-7 4h5',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  repeat: 'm16 2 4 4-4 4m4-4H8q-5 0-5 6M8 22l-4-4 4-4m-4 4h12q5 0 5-6',
  flag: 'M12 3 2 21h20L12 3Zm0 7v4m0 3h.01',
  link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  drop: 'M6 4v9q0 3 3 3h10m-5-5 5 5-5 5',
}
export function icon(name, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="${name === 'more' ? 3.5 : 1.9}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
}
