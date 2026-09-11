import { Suspense, lazy, useCallback, useMemo, type ReactNode } from "react";
import { BrowserRouter, Routes, Route, useParams, useLocation, Navigate } from "react-router-dom";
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
import { NetworkProvider, useNetwork } from "./config/network";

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

function DefaultSpaceRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/space/1${search}`} replace />;
}

// Solana providers keyed on the runtime cluster so a network switch fully
// resets the connection and wallet state.
function ChainProviders({ children }: { children: ReactNode }) {
  const { endpoint, network } = useNetwork();
  const { search } = useLocation();
  const launch = new URLSearchParams(search);
  const studioPreview = launch.has("studioAvatar") || launch.has("studioApi");
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);
  const handleWalletError = useCallback((error: Error) => {
    console.error(`[wallet] ${error.message}`, error);
  }, []);

  return (
    <ConnectionProvider key={network} endpoint={endpoint}>
      <WalletProvider key={studioPreview ? "studio" : "chain"} wallets={wallets} autoConnect={!studioPreview} onError={handleWalletError}>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <FirstPartyAnalyticsTracker />
      <Analytics />
      <NetworkProvider>
        <ChainProviders>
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
              <Route path="*" element={<DefaultSpaceRedirect />} />
            </Routes>
        </ChainProviders>
      </NetworkProvider>
    </BrowserRouter>
  );
}
