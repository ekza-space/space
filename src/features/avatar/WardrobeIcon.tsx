const paths = {
  orbit: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z M4 12C-4 23 17 15 21 8c2-4-2-4-5-3 M7 5v3 M5.5 6.5h3 M18 17v3 M16.5 18.5h3",
  close: "M6 6l12 12M6 18 18 6",
  saved: "M20.4 5.5c-2.4-2.4-6.4-1.9-8.4.9-2-2.8-6-3.3-8.4-.9C.7 8.5 2 12.3 5 15.1L12 21l7-5.9c3-2.8 4.3-6.6 1.4-9.6Z",
  search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0Z M15 15l5 5",
  left: "M14.5 6 8.5 12l6 6",
  right: "M9.5 6l6 6-6 6",
  down: "m6 9 6 6 6-6",
  check: "m4 12 5 5L20 6",
  walk: "M15.5 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0ZM5 21l4-3 1-5 2-6 3 4 4 1M6 13l1.5-4L12 7m-2 6 5 3 2 5",
  turn: "M7 7C-2 10 3 17 12 17s14-7 5-10M8 14l4 3-4 3M12 4v7",
  shuffle: "M3 6h2c5 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2c2.2 0 3.5-1.7 5-3.5M14 9c1.5-2 2.6-3 4-3h3m-3-3 3 3-3 3",
  bag: "M4 8h16l1 13H3L4 8Zm4 2V7a4 4 0 0 1 8 0v3",
  upload: "M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  wardrobe: "M9 5a3 3 0 1 1 3 3v2L2.5 17a1 1 0 0 0 .6 2h17.8a1 1 0 0 0 .6-2L12 10",
  filter: "M4 8h4m4 0h8M4 16h9m4 0h3M12 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
};

export function WardrobeIcon({ name, size = 20, filled = false }: {
  name: keyof typeof paths; size?: number; filled?: boolean;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
