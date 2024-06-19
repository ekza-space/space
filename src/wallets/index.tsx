import React, { useEffect } from "react";
import * as fcl from "@onflow/fcl";
import { useSigningClient } from "./keplr/components/cosmwasm";

export default function UniversalWallet({
  setShowConnect,
  setWalletConnected,
  resetCharacter,
}) {
  const { disconnect, connectWallet, signingClient, client } =
    useSigningClient();

  useEffect(() => {
    if (signingClient) {
      console.log("cosmos state changed: ", signingClient);
      console.log("client: ", client);
    }
  }, [signingClient, client]);

  const handleLoginCosmos = async () => {
    try {
      console.log("connecting to cosmos...");
      await connectWallet();
      setShowConnect(false);
    } catch (error) {
      console.error("Failed to connect to Cosmos:", error);
    }
  };

  const handleLogoutCosmos = () => {
    try {
      console.log("logout cosmos... signingClient:", signingClient);
      console.log("logout cosmos... client", client);
      if (disconnect) disconnect();
      window.keplr.disable();
      setWalletConnected(false);
      setShowConnect(false);
    } catch (error) {
      console.error("Failed to logout from Cosmos:", error);
    }
  };

  return (
    <div className="absolute z-30 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white p-6 rounded-lg shadow-lg">
      <div>
        <p className="text-lg font-semibold mb-2">Select wallet:</p>
        <div className="m-2">
          {signingClient ? (
            <p
              onClick={handleLogoutCosmos}
              className="hover:cursor-pointer hover:underline text-blue-600"
              role="button"
              aria-label="Logout from Keplr"
            >
              Logout Keplr
            </p>
          ) : (
            <p
              onClick={handleLoginCosmos}
              className="hover:cursor-pointer hover:underline text-blue-600"
              role="button"
              aria-label="Login to Keplr"
            >
              Login Keplr
            </p>
          )}
        </div>
        <p
          onClick={() => setShowConnect(false)}
          className="hover:cursor-pointer hover:underline text-red-600 mt-4"
          role="button"
          aria-label="Close wallet selection"
        >
          Close
        </p>
      </div>
    </div>
  );
}
