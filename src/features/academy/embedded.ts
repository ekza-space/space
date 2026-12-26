// Defined only by the self-contained Academy build. Vite and portable web
// previews retain the optional catalog, WebXR and external lesson links.
declare const __EKZA_OFFLINE__: boolean;
export const embedded = typeof __EKZA_OFFLINE__ !== "undefined" && __EKZA_OFFLINE__;
