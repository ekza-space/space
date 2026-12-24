import { root } from "./root";
import App from "./App";
import { connectLanding } from "./landingEmbed";

const disconnectLanding = connectLanding(window);
if (disconnectLanding) import.meta.hot?.dispose(disconnectLanding);

root.render(<App />);
