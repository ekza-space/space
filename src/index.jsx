import { createRoot } from "react-dom/client";
import App from "./App";
import { SayHi } from "./components/hi";

let appStatus = process.env.NODE_ENV;
document.body.innerHTML = '<div style="height: 100%" id="app"></div>';
const root = createRoot(document.getElementById("app"));
root.render(
  <>
    {appStatus === "production" && <SayHi />}
    <App />
  </>
);
