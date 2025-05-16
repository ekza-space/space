import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

export default function Header({
}) {

  return (
    <header
      key={"userName"}
      className="fixed top-0 z-20 w-full backdrop-blur backdrop-filter border-b border-gray-100"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4 pl-8">
          <h1 className="p-4 text-4xl font-audiowide dark:text-white">
            ekza space
          </h1>
          <a
            href="https://avatar.ekza.io"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
          >
            setup avatar
          </a>
        </div>

        <div className="p-4 pr-8 flex">
          <WalletMultiButton className="px-6 py-3 rounded-lg font-semibold transition-colors duration-200 focus:outline-none" />
        </div>
      </div>
    </header>
  );
}
