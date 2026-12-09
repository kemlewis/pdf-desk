const paths = {
  left: 'm14 6-6 6 6 6',
  right: 'm10 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  export: 'M13 4h7v7m0-7-9 9m6 0v7H4V7h7',
  upload: 'M12 16V4m-4 4 4-4 4 4M5 16v4h14v-4',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1M3 7v12h15l3-8H6l-3 8',
  help: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1-1.5 2m0 3h.01',
  lock: 'M7 10h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Zm1 0V7a4 4 0 1 1 8 0v3m-4 4v2',
  check: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11ZM8.5 12l2.5 2.5 4.5-5',
  panel: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 0v16',
  grid: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
  rotate: 'M20 4v6h-6m5.5 0a8 8 0 1 0 .5 5',
  undo: 'm8 4-5 5 5 5M3 9h11a5 5 0 0 1 0 10h-3',
  redo: 'm16 4 5 5-5 5m5-5H10a5 5 0 0 0 0 10h3',
  text: 'M5 7V5h14v2m-7-2v14m-3 0h6',
  bold: 'M7 4h6a4 4 0 0 1 0 8H7m0-8v16h7a4 4 0 0 0 0-8h-1',
  italic: 'M10 4h9m-7 16H3m12-16L7 20',
  'align-left': 'M4 5h16M4 10h10M4 15h16M4 20h10',
  'align-center': 'M4 5h16m-13 5h10M4 15h16m-13 5h10',
  'align-right': 'M4 5h16m0 5H10M4 15h16m0 5H10',
  'align-justify': 'M4 5h16M4 10h16M4 15h16M4 20h16',
  'align-top': 'M4 4h16m-8 4v12m-4-8 4-4 4 4',
  'align-middle': 'M4 12h16m-8-9v5m-3-3 3 3 3-3m-3 11v5m-3-2 3-3 3 3',
  'align-bottom': 'M4 20h16m-8-4V4m-4 8 4 4 4-4',
  fill: 'm7 3 10 10-5 5H8l-5-5 7-7m-5 5h10m4 3s3 3 3 5a2 2 0 1 1-4 0c0-2 1-5 1-5Z',
  border: 'M4 4h16v16H4z',
  comment: 'M4 5h16v12H10l-5 4v-4H4zm4 4h8m-8 4h6',
  signature: 'M4 18c4.5-7.5 8-13 10-12 1.5 1-3 8-2 9s3-3 4-2-1 3 1 3h4M3 21h18',
  trash: 'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7',
  fitPage: 'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M9 7h6v10H9z',
  fitWidth: 'M4 5v14M20 5v14M7 12h10m-7-3-3 3 3 3m4-6 3 3-3 3',
  page: 'M7 3h7l5 5v13H5V3Zm7 0v5h5M8 12h7m-7 4h7',
  pageTurn: 'M15 5V3H5v18h10v-3m-5-7h10m-4-4 4 4-4 4',
  layers: 'M8 3h7l4 4v11H8zM15 3v5h4M5 7H3v14h13v-2',
  invertSelection: 'M3 5h8v8H3zm10 6h8v8h-8zm-8-2 1 1 3-3',
  cursor: 'm5 3 13 9-6 1-2 6Z',
}

export function Icon({ name, size = 18 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
