import { Suspense, lazy, useCallback, useMemo } from "react";
import { BrowserRouter, Routes, Route, useParams, Navigate } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import { FirstPartyAnalyticsTracker } from "./analytics/first-party";
import "@solana/wallet-adapter-react-ui/styles.css";
import {
  ConnectionProvider,
  WalletProvider
} from "@solana/wallet-adapter-react";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import Ekza from "./components/ekza";
import { getSolanaEndpoint } from "./config/appConfig";

const DemoScene = lazy(() => import("./components/scenes/DemoScene"));
const DemoHeroScene = lazy(() => import("./components/scenes/DemoHeroScene"));
const MintPage = lazy(() => import("./components/mint/MintPage"));
const LegalPage = lazy(() => import("./components/legal/LegalPage"));

const isValidSpaceId = (value: string | undefined) =>
  value !== undefined && /^[1-9]\d{0,6}$/.test(value);

function EkzaWithSpace() {
  const { spaceId } = useParams();
  // Space ids are positive integers; anything else goes to the catalogue.
  if (!isValidSpaceId(spaceId)) return <Navigate to="/mint" replace />;
  return <Ekza routeContext={{ type: "space", id: spaceId }} />;
}

function EkzaCosmos() {
  return <Ekza routeContext={{ type: "cosmos" }} />;
}

function EkzaCube() {
  return <Ekza routeContext={{ type: "cube" }} />;
}

export default function App() {
  const endpoint = useMemo(() => getSolanaEndpoint(), []);
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);
  const handleWalletError = useCallback((error: Error) => {
    // Keep wallet errors visible but concise; this helps debug extension-side failures.
    console.error(`[wallet] ${error.message}`, error);
  }, []);

  return (
    <BrowserRouter>
      <FirstPartyAnalyticsTracker />
      <Analytics />
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={wallets} autoConnect onError={handleWalletError}>
          <WalletModalProvider>
            <Routes>
              <Route
                path="/demo"
                element={
                  <Suspense fallback={null}>
                    <DemoScene />
                  </Suspense>
                }
              />
              <Route
                path="/demo2"
                element={
                  <Suspense fallback={null}>
                    <DemoHeroScene />
                  </Suspense>
                }
              />
              <Route
                path="/mint"
                element={
                  <Suspense fallback={null}>
                    <MintPage />
                  </Suspense>
                }
              />
              <Route
                path="/legal/:doc?"
                element={
                  <Suspense fallback={null}>
                    <LegalPage />
                  </Suspense>
                }
              />
              <Route path="/space/:spaceId" element={<EkzaWithSpace />} />
              <Route path="/cosmos" element={<EkzaCosmos />} />
              <Route path="/cube" element={<EkzaCube />} />
              <Route path="*" element={<Navigate to="/space/1" replace />} />
            </Routes>
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </BrowserRouter>
  );
}
