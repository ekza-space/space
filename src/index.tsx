import { createRoot } from "react-dom/client";
import App from "./App";

import { Buffer } from 'buffer';
window.Buffer = Buffer;

document.body.innerHTML = '<div style="height: 100%" id="app"></div>';


const root = createRoot(document.getElementById("app"));
root.render(<App />);
