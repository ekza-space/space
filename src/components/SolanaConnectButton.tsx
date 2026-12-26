import { tr } from "../i18n";
import { useCallback, useMemo, useState } from "react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";

type SolanaConnectButtonProps = {
  className?: string;
};

const canConnect = (readyState: WalletReadyState) =>
  readyState === WalletReadyState.Installed ||
  readyState === WalletReadyState.Loadable;

export default function SolanaConnectButton({
  className = "",
}: SolanaConnectButtonProps) {
  const {
    connected,
    connecting,
    connect,
    disconnect,
    publicKey,
    wallet,
  } = useWallet();
  const { setVisible: setWalletModalVisible } = useWalletModal();
  const [errorMessage, setErrorMessage] = useState("");

  const walletReady = wallet ? canConnect(wallet.readyState) : false;
  const shortAddress = useMemo(() => {
    if (!publicKey) return "";
    const base58 = publicKey.toBase58();
    return `${base58.slice(0, 4)}..${base58.slice(-4)}`;
  }, [publicKey]);

  const handleClick = useCallback(async () => {
    setErrorMessage("");

    if (connected) {
      try {
        await disconnect();
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : tr("Wallet disconnect failed")
        );
      }
      return;
    }

    if (!wallet) {
      setWalletModalVisible(true);
      return;
    }

    if (!walletReady) {
      setErrorMessage(
        tr("{0} is not detected. Enable or unlock the extension, then try again.", wallet.adapter.name)
      );
      setWalletModalVisible(true);
      return;
    }

    try {
      await connect();
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : tr("Wallet connect failed");
      setErrorMessage(reason);
      setWalletModalVisible(true);
    }
  }, [
    connect,
    connected,
    disconnect,
    setWalletModalVisible,
    wallet,
    walletReady,
  ]);

  const label = connected
    ? shortAddress || tr("Connected")
    : connecting
      ? tr("Connecting...")
      : wallet && walletReady
        ? tr("Connect")
        : tr("Select Wallet");

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={connecting}
        onClick={() => {
          void handleClick();
        }}
        className={className}
      >
        {label}
      </button>
      {errorMessage ? (
        <div className="max-w-56 text-right text-[11px] leading-4 text-red-200">
          {errorMessage}
        </div>
      ) : null}
    </div>
  );
}
