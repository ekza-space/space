import { useEffect } from "react";
import UniversalWallet from "../wallets";
import * as fcl from "@onflow/fcl";
import { useSigningClient } from "../wallets/keplr";

export default function Header({
  setShowEditor,
  user,
  setShowConnect,
  userName,
  walletConnected,
}) {
  const { signingClient, client, walletAddress } = useSigningClient();
  useEffect(() => {
    console.log("userName: ", userName);
    console.log("walletConnected: ", walletConnected);
    console.log("walletConnected: ", walletConnected);
    console.log("signingClient: ", signingClient);
    console.log("client: ", client);
  }, [userName, walletConnected, signingClient]);

  return (
    <header
      key={userName}
      className="fixed top-0 z-20 w-full backdrop-blur backdrop-filter border-b border-gray-100"
    >
      <div className="flex items-center justify-between">
        {/* LOGO */}
        <h1 className="p-4 pl-8 text-4xl font-audiowide dark:text-white">
          ekza space
        </h1>
        {/* todo: add username support */}
        {/* <p className="dark:text-white">{userName ? userName.addr : ""}</p> */}
        {/* MENU */}
        <div className="p-4 pr-8 flex">
          {client && walletAddress && (
            <p
              onClick={() => {
                setShowEditor((value) => !value);
              }}
              className="text-xl hover:cursor-pointer dark:text-white m-2"
            >
              config
            </p>
          )}

          <p
            className="text-xl hover:cursor-pointer dark:text-white m-2"
            // onClick={fcl.authenticate}
            onClick={() => setShowConnect(true)}
          >
            {signingClient ? "logout" : "login"}
          </p>
          {/* {!walletConnected ? (
            <p
              className="text-xl hover:cursor-pointer dark:text-white m-2"
              // onClick={fcl.authenticate}
              onClick={() => setShowConnect(true)}
            >
              connect
            </p>
          ) : (
            <p
              className="text-xl hover:cursor-pointer dark:text-white m-2"
              onClick={logout}
            >
              logout
            </p>
          )} */}
        </div>
      </div>
    </header>
  );
}
