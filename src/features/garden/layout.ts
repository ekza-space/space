import type { XYZ } from "../academy/kit";
import type { Plant } from "./forest";
import type { Entry } from "./publications";

export type Plot = { key: string; position: XYZ; local?: Plant; entry?: Entry };
export type Clearing = { plots: Plot[]; radius: number };

// Keep the public avenue independent of a visitor's private collection. The
// entrance is always clear, even when another batch of publications arrives.
export function planGarden(plants: Plant[], entries: Entry[], active: string): Clearing {
  const local = plants.filter((p) => p.key !== active).slice(0, 12);
  const primary = plants.find((p) => p.key === active);
  const plots: Plot[] = [{ key: "home", local: primary, position: [0, 0, -1.7] }];
  for (const [i, entry] of entries.entries()) {
    const side = i % 2 ? 1 : -1;
    const lane = i % 4 < 2 ? 7.2 : 15.5;
    plots.push({
      key: entry.id,
      entry,
      position: [side * lane, 0, -4 - Math.floor(i / 4) * 9 - (lane > 10 ? 3 : 0)],
    });
  }
  for (const [i, plant] of local.entries()) {
    const side = i % 2 ? 1 : -1;
    plots.push({
      key: plant.key,
      local: plant,
      position: [side * (i % 4 < 2 ? 9 : 17), 0, 4 + Math.floor(i / 4) * 8],
    });
  }
  const radius = Math.max(21, ...plots.map(({ position: [x, , z] }) => Math.ceil(Math.hypot(x, z) + 5)));
  return { plots, radius };
}

export function nearestPlot(plots: Plot[], [x, , z]: XYZ) {
  let nearest: Plot | undefined;
  let distance = 5.6;
  for (const plot of plots) {
    const d = Math.hypot(plot.position[0] - x, plot.position[2] - z);
    if (d < distance) {
      nearest = plot;
      distance = d;
    }
  }
  return nearest;
}

// A direct link may point to a publication outside the current page.
export function visibleGarden(state: {
  active: string;
  plants: Plant[];
  entries: Entry[];
  publication?: string;
  guestTree?: Plant;
}) {
  const view = planGarden(state.plants, state.entries, state.active);
  if (state.publication && state.guestTree && !state.entries.some((e) => e.id === state.publication)) {
    const { doc, sourceAuthor } = state.guestTree;
    view.plots[0] = {
      key: state.publication,
      position: [0, 0, -1.7],
      entry: {
        id: state.publication,
        title: doc.title,
        author: sourceAuthor ?? "",
        questions: doc.turns.length,
        branches: doc.branches.length,
        mine: false,
      },
    };
  }
  return view;
}

// Stop on the near side of the midpoint between two successive plots.
export const approachPosition = ([x, , z]: XYZ): XYZ => [x, 2, z + 3.6];
