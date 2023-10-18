import React, { useEffect } from "react";
import * as fcl from "@onflow/fcl";
import { useSigningClient } from "./keplr/components/cosmwasm";

export default function UniversalWallet({
  setShowConnect,
  setWalletConnected,
  resetCharacter,
}) {
  const { connectWallet, signingClient, client } = useSigningClient();

  useEffect(() => {
    if (signingClient) {
      // cosmos
      console.log("cosmos state changed: ", signingClient);
      console.log("client: ", client);
    }
  }, [signingClient]);

  function connectCosmos() {
    console.log("connecting to cosmos...");
    if (connectWallet) {
      connectWallet();
    }
  }

  function connectFlow() {
    console.log("connecting to flow...");
    // todo: save to localstorage that login with flow...
    fcl.authenticate();
    setWalletConnected(true);
    setShowConnect(false);
  }

  function logout() {
    setWalletConnected(false);
    resetCharacter();
    fcl.unauthenticate();
    // setUserName("");
    setShowConnect(false);
  }

  function logoutCosmos() {
    console.log("logout cosmos...", signingClient);
    signingClient?.disconnect();
    window.keplr.disable(); // todo: probably should be moved to package disconnect method like connectWallet
  }

  return (
    <div
      className="absolute z-30 top-1/2 left-1/2 
                 transform -translate-x-1/2 -translate-y-1/2 
                 bg-green-500 p-4 rounded-lg"
    >
      <div className="">
        <p>Select blockchain you want to connect: </p>
        <div className="m-2">
          <p
            onClick={connectCosmos}
            className="hover:cursor-pointer hover:underline"
          >
            login cosmos
          </p>
          <p
            onClick={() => logoutCosmos()}
            className="hover:cursor-pointer hover:underline"
          >
            logout cosmos
          </p>
        </div>
        <div className="m-2">
          <p
            onClick={connectFlow}
            className="hover:cursor-pointer hover:underline"
          >
            login flow
          </p>
          <p
            onClick={() => logout()}
            className="hover:cursor-pointer hover:underline"
          >
            logout flow
          </p>
        </div>
        <p
          onClick={() => setShowConnect(false)}
          className="hover:cursor-pointer hover:underline"
        >
          close
        </p>
      </div>
    </div>
  );
}
