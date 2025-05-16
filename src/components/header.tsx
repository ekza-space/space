import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

export default function Header({
}) {

  return (
    <header
      key={"userName"}
      className="fixed top-0 z-20 w-full backdrop-blur backdrop-filter border-b border-gray-100"
    >
      <div className="flex items-center justify-between">
        <h1 className="p-4 pl-8 text-4xl font-audiowide dark:text-white">
          ekza space
        </h1>

        <div className="p-4 pr-8 flex">
          <WalletMultiButton className="px-6 py-3 rounded-lg font-semibold transition-colors duration-200 focus:outline-none" />
        </div>
      </div>
    </header>
  );
}
