const cleanEnv = (value: string | undefined) => value?.trim() ?? "";

export const appConfig = {
  realtime: {
    socketUrl: cleanEnv(import.meta.env.VITE_SOCKET_URL),
    productionSocketUrl: "https://wss.ekza.io",
  },
  performance: {
    grassInstances: Number(import.meta.env.VITE_GRASS_INSTANCES || 50000),
    lowEndGrassInstances: Number(
      import.meta.env.VITE_LOW_END_GRASS_INSTANCES || 12000
    ),
  },
} as const;

export function getSocketUrl() {
  if (appConfig.realtime.socketUrl) return appConfig.realtime.socketUrl;
  // A guest package can be moved with its dedicated room server. Never
  // contact the full site's production host implicitly from that build.
  if (import.meta.env.MODE === "guest" || import.meta.env.MODE === "characters") return window.location.origin;
  return import.meta.env.PROD ? appConfig.realtime.productionSocketUrl : "";
}
