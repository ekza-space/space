import { useCallback, useMemo } from "react";
import { BrowserRouter, Routes, Route, useParams, Navigate } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import { FirstPartyAnalyticsTracker } from "./analytics/first-party";
import "@solana/wallet-adapter-react-ui/styles.css";
import {
  ConnectionProvider,
  WalletProvider
} from "@solana/wallet-adapter-react";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { clusterApiUrl } from "@solana/web3.js";
import Ekza from "./components/ekza";

function EkzaWithSpace() {
  const { spaceId } = useParams();
  return <Ekza routeContext={{ type: "space", id: spaceId }} />;
}

function EkzaCosmos() {
  return <Ekza routeContext={{ type: "cosmos" }} />;
}

function EkzaCube() {
  return <Ekza routeContext={{ type: "cube" }} />;
}

export default function App() {
  const network = WalletAdapterNetwork.Devnet;
  const endpoint = useMemo(() => clusterApiUrl(network), [network]);
  const wallets = useMemo(() => [new PhantomWalletAdapter()], [network]);
  const handleWalletError = useCallback((error: Error) => {
    // Keep wallet errors visible but concise; this helps debug extension-side failures.
    console.error(`[wallet] ${error.message}`, error);
  }, []);

  return (
    <BrowserRouter>
      <FirstPartyAnalyticsTracker />
      <Analytics />
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={wallets} onError={handleWalletError}>
          <WalletModalProvider>
            <Routes>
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
