const icons = {
  chat: "M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 5h8m-8 4h5",
  back: "M20 12H4m7-7-7 7 7 7",
  math: "M3 19V5m0 14h18M4 6q8 24 16-3M9 10l11 8",
  keys: "M3 5h18v14H3zM9 5v14m6-14v14M8 5h2v7H8zm6 0h2v7h-2z",
  chess: "M5 21h14m-13-3h12l-1-8-4-6-4-2v4l-6 6 3 2 5-3-2 4-3 3m5-10h.2",
  flip: "M3 9a9 9 0 0 1 16-3l1 2m0-5v5h-5m6 7a9 9 0 0 1-16 3l-1-2m0 5v-5h5",
  bulb: "M9 18h6m-5 4h4m-5-7c0-2-4-3-4-7a7 7 0 0 1 14 0c0 4-4 5-4 7z",
  book: "M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14",
  expand: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
  collapse: "M4 10h6V4m4 0v6h6m0 4h-6v6m-4 0v-6H4",
  vr: "M5 6h14q3 0 3 4v5q0 3-3 3h-3l-3-3h-2l-3 3H5q-3 0-3-3v-5q0-4 3-4Zm3 6a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm10 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  link:"M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  next: "m9 5 7 7-7 7",
  prev: "m15 5-7 7 7 7",
  down: "m6 9 6 6 6-6",
  close: "m6 6 12 12M6 18 18 6",
  again: "M4 10a8.5 8.5 0 1 1 .5 6M4 4v6h6",
  volume: "M3 9h4l5-4v14l-5-4H3Zm13 0q3 3 0 6m3-9q6 6 0 12",
  mute: "M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5",
  bluetooth: "m6 7 11 10-5 4V3l5 4L6 17",
  play: "M7 4v16l13-8Z",
  pause: "M8 5v14m8-14v14",
  music:
    "M10 17V5l10-2v12M10 17a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0Zm10-2a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0ZM10 9l10-2",
  cube: "m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6m0-10v.6",
  check: "m4 12 6 6L20 6",
};
export function Icon({ id }: { id: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[id]} />
    </svg>
  );
}
