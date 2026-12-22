import type { Tool } from "./model";

const paths = {
  cloud: "M7 18H6a4 4 0 0 1-.45-7.97A6.5 6.5 0 0 1 18.3 9a4.5 4.5 0 0 1-.8 9H17M12 20v-9m-3 3 3-3 3 3",
  back: "M19 12H5m7-7-7 7 7 7",
  close: "M6 6l12 12M18 6 6 18",
  undo: "M9 5 3 11l6 6M4 11h10a7 7 0 0 1 7 7",
  redo: "m15 5 6 6-6 6m5-6H10a7 7 0 0 0-7 7",
  share: "M12 15V3M7 8l5-5 5 5M5 12H3v8h18v-8h-2",
  play: "M6 4v16l13-8Z",
  edit: "m4 16 12-12 4 4L8 20H4v-4ZM13 7l4 4",
  restart: "M4 4v6h6m-6 0a8 8 0 1 1 2 8",
  copy: "M9 9h12v12H9zM15 5V3H3v12h2",
  file: "M3 6h7l2 2h9v12H3zM9 14h6m-3-3v6",
  check: "m4 12 5 5L20 6",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill={name === "play" ? "currentColor" : "none"}
    stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}

const blockColors = {
  grass: ["#a9ef80","#409963","#62cf86"], path: ["#ffdf97","#c27c4c","#f4a761"], ice: ["#aaf5ff","#5480e7","#5ac9ff"],
};
export function Piece({ tool }: { tool: Tool }) {
  const colors = blockColors[tool as keyof typeof blockColors];
  return <svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true">
    {colors && <>
      <path fill={colors[1]} d="M4 16 24 25 44 16v17L24 43 4 33Z"/>
      <path fill={colors[2]} d="M4 16 24 25v18L4 33Z"/>
      <path fill={colors[0]} d="M4 16 24 6 44 16 24 26Z"/>
      <path fill="#fff" opacity=".6" d="m12 15 9-4 3 1.5-9 4z"/>
    </>}
    {tool === "pine" && <>
      <path fill="#cf8750" d="M20 27h8v17h-8z"/><path fill="#159578" d="M24 9 6 36h36Z"/>
      <path fill="#36cd9c" d="M24 5 9 28h30Z"/><path fill="#8af7ab" d="M24 2 13 20h22Z"/>
    </>}
    {tool === "bloom" && <>
      <path fill="#cd8757" d="M20 22h8v22h-8z"/><circle cx="15" cy="24" r="11" fill="#e2548e"/>
      <circle cx="33" cy="22" r="11" fill="#ff88b2"/><circle cx="23" cy="15" r="12" fill="#ffc0dc"/>
      <circle cx="25" cy="26" r="8" fill="#ff87ae"/>
    </>}
    {tool === "crystal" && <>
      <path fill="#9e86f9" d="M4 21 20 25 21 43 7 35Z"/><path fill="#de90fb" d="m43 15-13 7-4 20 13-8Z"/>
      <path fill="#62edf8" d="M24 3 15 20l9 24 9-24Z"/><path fill="#5290ff" d="M24 3v41l9-24Z"/>
    </>}
    {tool === "star" && <>
      <path fill="#ffc42b" stroke="#ffe889" strokeWidth="2" strokeLinejoin="round"
        d="m24 3 6.6 13.5 14.8 2.1-10.7 10.5 2.5 14.7L24 36.9l-13.2 6.9 2.5-14.7L2.6 18.6l14.8-2.1Z"/>
      <path fill="#fff2af" d="M24 4v21l-19-6 13-2Z"/>
    </>}
    {tool === "raise" && <g fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <path stroke="#9f9def" d="m6 34 18 9 18-9M6 25l18 9 18-9"/><path stroke="#cdf8ff" d="M24 24V4M14 14 24 4l10 10"/>
    </g>}
    {tool === "erase" && <>
      <path fill="#ebedff" d="m3 29 19-20 18 17-15 16H15Z"/>
      <path fill="#ff849f" d="m13 18 15-15 17 17-15 15Z"/><path fill="#afacdf" d="M16 39h29v4H16Z"/>
    </>}
  </svg>;
}
