import * as fcl from "@onflow/fcl";

export default function Header({ setShowEditor, user, resetCharacter }) {
  function logout() {
    resetCharacter();
    fcl.unauthenticate();
  }
  return (
    <header className="fixed top-0 z-20 w-full backdrop-blur backdrop-filter border-b border-gray-100">
      <div className="flex items-center justify-between">
        {/* LOGO */}
        <h1 className="p-4 pl-8 text-4xl font-audiowide dark:text-white">
          ekza space
        </h1>

        <p className="dark:text-white">{user.loggedIn ? user.addr : ""}</p>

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
          {!user.loggedIn ? (
            <p
              className="text-xl hover:cursor-pointer dark:text-white m-2"
              onClick={fcl.authenticate}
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
          )}
        </div>
      </div>
    </header>
  );
}
