import { colony, Field, shape, type Point, type Tool } from "./model";

export const speeds = [1, 2, 4, 8, 16];
type Save = { view?: Life["view"]; cells: Int16Array; generation: number; population: number };

export class Life {
  field = colony();
  tool: Tool = "glider";
  turns = 0;
  stamp = shape(this.tool);
  cursor: Point | null = null;
  drops: Point[] = [];
  playing = true;
  speed = 4;
  drawing = false;
  viewport?: DOMRect;
  help = false;
  revision = 0;
  view = { auto: true, angle: 0.39, pitch: 0.71, zoom: 1, x: 0, z: 0 };
  private history: Save[] = [];
  private elapsed = 0;
  private listeners = new Set<() => void>();
  snapshot = () => this.revision;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  protected notify() {
    this.revision++;
    for (const fn of this.listeners) fn();
  }

  private checkpoint(saveView = false) {
    const { cells, generation, population } = this.field;
    this.history.push({
      cells: cells.slice(),
      generation,
      population,
      view: saveView ? { ...this.view } : undefined,
    });
    if (this.history.length > 32) this.history.shift();
  }
  get canUndo() {
    return this.history.length > 0;
  }
  undo() {
    const saved = this.history.pop();
    if (!saved) return;
    this.drops = [];
    if (saved.view) Object.assign(this.view, saved.view);
    this.field.cells.set(saved.cells);
    this.field.generation = saved.generation;
    this.field.population = saved.population;
    this.playing = false;
    this.elapsed = 0;
    this.notify();
  }
  reset(empty: boolean) {
    this.checkpoint(true);
    if (!empty) this.home();
    this.drops = [];
    this.field = empty ? new Field() : colony();
    this.playing = !empty;
    this.elapsed = 0;
    this.notify();
  }
  experiment() {
    this.reset(true);
    this.choose("glider");
    this.put([29, 21], false);
    this.home(true);
    this.view.zoom = 3;
    this.view.x = this.view.z = -2;
    this.guide(false);
  }
  choose(tool: Tool, turns = 0) {
    this.tool = tool;
    this.turns = turns % 4;
    this.stamp = shape(tool, this.turns);
    this.notify();
  }
  get brush() {
    return this.tool === "pen" || this.tool === "erase";
  }
  put([x, z]: Point, start = true) {
    if (start) this.checkpoint();
    this.drops = this.brush ? [] : [[x, z]];
    this.field.stamp(this.stamp, x, z, this.tool === "erase");
    this.elapsed = 0;
    this.notify();
  }
  sprinkle() {
    this.checkpoint();
    // Give each glider its own sector so all six appear even on a blank board.
    this.drops = [];
    for (let i = 0; i < 6; i++) {
      const x = 2 + (i % 3) * 21 + Math.floor(Math.random() * 17);
      const z = 2 + Math.floor(i / 3) * 24 + Math.floor(Math.random() * 20);
      this.drops.push([x, z]);
      this.field.stamp(shape("glider", i % 4), x, z);
    }
    this.elapsed = 0;
    this.notify();
  }
  toggle() {
    this.playing = !this.playing;
    this.elapsed = 0;
    this.notify();
  }
  cycle() {
    this.speed = speeds[(speeds.indexOf(this.speed) + 1) % speeds.length];
    this.elapsed = 0;
    this.notify();
  }
  step() {
    this.playing = false;
    this.elapsed = 0;
    this.field.step();
    this.notify();
  }
  tick(delta: number) {
    if (!this.playing || this.drawing || this.help || !this.field.population) return;
    this.elapsed += Math.min(0.25, delta) * this.speed;
    if (this.elapsed < 1) return;
    while (this.elapsed >= 1) {
      this.field.step();
      this.elapsed--;
    }
    this.notify();
  }
  guide(open: boolean) {
    this.help = open;
    this.notify();
  }
  home(top = false) {
    Object.assign(this.view, {
      auto: !top,
      angle: top ? 0 : 0.39,
      pitch: top ? Math.PI / 2 : 0.71,
      zoom: 1,
      x: 0,
      z: 0,
    });
    this.cursor = null;
  }
}
