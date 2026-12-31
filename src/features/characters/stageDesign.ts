import { CanvasTexture, SRGBColorSpace } from "three";

export const themes = {
  jazz: { sky: "#23162e", glow: "#ca526d", halo: "#ffb979", rim: "#ff9363", floor: "#371b2d" },
  garden: { sky: "#171933", glow: "#219d8c", halo: "#a6ffe4", rim: "#4be8bd", floor: "#1b293e" },
  lounge: { sky: "#21152f", glow: "#9251d6", halo: "#d0aeff", rim: "#bd85ff", floor: "#271a35" },
};

export type Theme = keyof typeof themes;

// A single painted skydome for the distant stars, the planet and its orbit.
// Work in stage units so the halo stays centred behind the head at every aspect.
export function backdrop(theme: Theme) {
  const { sky, glow, halo } = themes[theme];
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const c = canvas.getContext("2d")!;
  c.translate(1024, 512);
  c.scale(400, 400);
  c.fillStyle = sky;
  c.fillRect(-2.56, -1.28, 5.12, 2.56);

  function haze(x: number, y: number, r: number, color: string) {
    const gradient = c.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = gradient;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  haze(0, -0.05, 1.18, glow);
  haze(-0.63, 0.3, 0.81, "#f381565e");
  haze(0.7, -0.1, 0.9, "#733afa4e");

  // Fixed pattern prevents speckles jumping when a user changes styles.
  for (let i = 1; i < 520; i++) {
    const x = (((i * 0.618034) % 1) - 0.5) * 4;
    const y = (((i * 0.414214) % 1) - 0.5) * 2;
    const size = i % 13 ? 0.0017 : 0.0034;
    c.fillStyle = i % 3 ? "#fff2de65" : "#f2fbffbd";
    c.beginPath();
    c.arc(x, y, size, 0, 2 * Math.PI);
    c.fill();
  }
  c.save();
  c.translate(0, -0.026);
  c.rotate(-0.27);
  c.beginPath();
  c.ellipse(0, 0, 1.08, 0.227, 0, 0, Math.PI * 2);
  c.strokeStyle = halo + "65";
  c.lineWidth = 0.002;
  c.stroke();
  c.restore();

  const planet = c.createLinearGradient(0, -0.5, 0, 0.35);
  planet.addColorStop(0, halo + "62");
  planet.addColorStop(0.55, glow + "d8");
  planet.addColorStop(1, sky);
  c.fillStyle = planet;
  c.beginPath();
  c.arc(0, 0, 0.565, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 0.004;
  c.strokeStyle = halo;
  c.shadowBlur = 12;
  c.shadowColor = halo;
  c.stroke();
  c.shadowBlur = 0;
  c.beginPath();
  c.arc(0, 0, 0.591, Math.PI * 1.04, Math.PI * 1.91);
  c.lineWidth = 0.0018;
  c.strokeStyle = halo + "80";
  c.stroke();

  for (const [x, y, r] of [
    [-0.7, -0.225, 0.035],
    [0.79, -0.35, 0.023],
    [0.67, -0.27, 0.01],
    [-0.44, -0.475, 0.013],
  ]) {
    haze(x, y, r * 3, halo + "87");
    c.fillStyle = "#fff6e2";
    c.beginPath();
    c.moveTo(x, y - r);
    for (const [u, v] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      c.quadraticCurveTo(x + r * (u + v) * 0.1, y + r * (v - u) * 0.1, x + r * u, y + r * v);
    }
    c.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// Each item has a measured footprint. Keep tall pieces in back, seats to
// either side, and overflow in front, preserving the character's sightline.
type Pose = [x: number, z: number, yaw: number, scale: number];
export function arrange(items: string[]): Record<string, Pose> {
  const sofa = items.includes("cloud-sofa");
  const piano = items.includes("tidal-piano");
  const shelf = items.includes("orbit-shelf");
  const palm = items.includes("banana-palm");
  const leftSeat = !sofa && piano && items.includes("apricot-chair");
  return {
    "cloud-sofa": [-0.877, -0.04, 0.58, 0.205],
    "tidal-piano": [0.88, -0.045, -0.54, 0.244],
    "orbit-shelf": [-0.74, -0.79, 0.46, 0.218],
    "banana-palm": [shelf ? 0.8 : -0.8, -0.79, shelf ? -0.5 : 0.5, 0.265],
    "sunset-lamp": shelf && palm ? [0.34, -1.06, 0, 0.244] : [0.8, -0.79, 0, 0.282],
    "sunday-table": sofa || leftSeat ? [-0.64, 0.596, 0, 0.216] : [-0.74, 0.15, 0, 0.25],
    "apricot-chair":
      piano && sofa
        ? [0.64, 0.596, -0.6, 0.209]
        : leftSeat
        ? [-0.8, 0.03, 0.61, 0.255]
        : [0.8, 0.03, -0.61, 0.255],
    "solstice-rug": [0, 0.06, 0, 0.335],
  };
}
