import { useEffect } from "react";
import UniversalWallet from "../wallets";
import * as fcl from "@onflow/fcl";

export default function Header({
  setShowEditor,
  user,
  setShowConnect,
  userName,
}) {
  useEffect(() => {
    console.log("userName: ", userName);
  }, [userName]);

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
        <p className="dark:text-white">{userName ? userName.addr : ""}</p>
        {/* MENU */}
        <div className="p-4 pr-8 flex">
          {user.loggedIn && (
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
            wallet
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
