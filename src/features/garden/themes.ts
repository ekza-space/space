// Keep the selector and stored preference independent of the lazy 3D bundle.
export const gardenStyles = [
  { id: "forest", name: "Лес" },
  { id: "wire", name: "Wireframe" },
] as const;

export type GardenStyle = (typeof gardenStyles)[number]["id"];

export function preferredStyle(value: string | null): GardenStyle {
  return gardenStyles.find(({ id }) => id === value)?.id ?? gardenStyles[0].id;
}
