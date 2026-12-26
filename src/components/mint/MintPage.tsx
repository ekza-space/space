import { tr } from "../../i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import SolanaConnectButton from "../SolanaConnectButton";
import NetworkSwitcher from "../NetworkSwitcher";
import { useNetwork } from "../../config/network";
import {
  useSpaceProgram,
  type SpaceConfigView,
  type SpaceView,
} from "../../chain/space/useSpaceProgram";
import { spaceCollectionLoadErrorMessage } from "../../chain/space/loadError";
import { loadSpaceCollection } from "../../chain/space/loadCollection";

const short = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;
const formatSol = (lamports: bigint) =>
  `${(Number(lamports) / LAMPORTS_PER_SOL).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  })} SOL`;

type MintStatus =
  | { kind: "idle" }
  | { kind: "pending"; spaceId: number }
  | { kind: "done"; spaceId: number; signature: string }
  | { kind: "error"; spaceId: number; message: string };

/**
 * Catalogue + checkout for spaces. Reads supply/price from the on-chain
 * Config, lists every id with its owner, and mints a free id with the
 * connected wallet. No server involved: the program is the store.
 */
export default function MintPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { connected, publicKey } = useWallet();
  const { fetchConfig, fetchAllSpaces, mintSpace, programId } = useSpaceProgram();
  const { network, explorerSuffix, isMainnet } = useNetwork();

  const [config, setConfig] = useState<SpaceConfigView | null | undefined>(undefined);
  const [spaces, setSpaces] = useState<SpaceView[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<MintStatus>({ kind: "idle" });
  const [selected, setSelected] = useState<number | null>(() => {
    const raw = Number(searchParams.get("space"));
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  });

  const reload = useCallback(async () => {
    setConfig(undefined);
    setLoadError(null);
    try {
      const next = await loadSpaceCollection(fetchConfig, fetchAllSpaces);
      setConfig(next.config);
      setSpaces(next.spaces);
    } catch (error) {
      console.warn("[spaces] unable to load collection from Solana", error);
      setLoadError(spaceCollectionLoadErrorMessage(error));
      setConfig(undefined);
    }
  }, [fetchAllSpaces, fetchConfig]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const byId = useMemo(() => {
    const map = new Map<number, SpaceView>();
    for (const space of spaces) map.set(space.spaceId, space);
    return map;
  }, [spaces]);

  const ownedByMe = useMemo(() => {
    if (!publicKey) return new Set<number>();
    const me = publicKey.toBase58();
    return new Set(spaces.filter((s) => s.owner.toBase58() === me).map((s) => s.spaceId));
  }, [publicKey, spaces]);

  const selectedSpace = selected ? byId.get(selected) ?? null : null;
  const selectedFree = selected !== null && !selectedSpace;
  const soldOut = config ? config.mintedSpaces >= config.totalSpaces : false;
  const perWalletReached =
    config && config.maxPerWallet > 0 ? ownedByMe.size >= config.maxPerWallet : false;

  const handleMint = async () => {
    if (!selected || !config) return;
    setStatus({ kind: "pending", spaceId: selected });
    try {
      const { signature } = await mintSpace(selected);
      setStatus({ kind: "done", spaceId: selected, signature });
      await reload();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus({ kind: "error", spaceId: selected, message });
    }
  };

  const explorer = explorerSuffix;

  return (
    <main className="min-h-screen bg-[#05060a] text-white">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-black/60 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link to="/space/1" className="font-audiowide text-xl tracking-wide">
              {tr("ekza space")}
            </Link>
            <span className="text-xs text-white/50">
              {isMainnet ? "mainnet" : network}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <NetworkSwitcher />
            <SolanaConnectButton className="rounded-lg border border-gray-800 bg-black/50 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40 disabled:opacity-60" />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_20rem]">
        <section>
          <aside className="mb-7 rounded-2xl border border-cyan-200/20 bg-cyan-200/5 p-5">
            <h2 className="text-lg font-bold text-cyan-100">{tr("Planet rooms · Coming soon on Solana")}</h2>
            <p className="my-2 text-sm leading-6 text-white/75">
              {tr("The first planet sale in SOL will support development of Ekza Space. Try a public art studio free for an hour. A demo rental does not reserve a purchase.")}
            </p>
            <Link to="/space/1#planets" className="inline-flex min-h-11 items-center rounded-full bg-cyan-200 px-5 text-sm font-bold text-slate-950">
              {tr("Explore demo planets")}
            </Link>
          </aside>
          <h1 className="text-2xl font-semibold sm:text-3xl">{isMainnet ? tr("Own a space") : tr("Test mint · Solana devnet")}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">
            {tr("Each space is a numbered NFT on Solana. The holder decides what stands in it, who may edit it, and whether it is open. Your layout is stored by Ekza and tied to the NFT — sell the NFT and the space goes with it.")}
          </p>

          {config === undefined && !loadError && (
            <p className="mt-8 text-sm text-white/60">{tr("Loading collection…")}</p>
          )}
          {loadError && (
            <div
              className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm text-amber-100"
              role="alert"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void reload()}
                className="rounded-lg border border-amber-100/25 bg-amber-100/10 px-3 py-2 text-xs font-semibold transition-colors hover:bg-amber-100/20"
              >
                {tr("Retry")}
              </button>
            </div>
          )}
          {config === null && !loadError && (
            <div className="mt-8 rounded-xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm text-amber-100">
              {tr("The Ekza Space collection is not initialised on Devnet yet.")}
            </div>
          )}

          {config && (
            <>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/80">
                <span>
                  <span className="text-white/50">{tr("Price")}</span> {formatSol(config.priceLamports)}{!isMainnet && " · Devnet"}
                </span>
                <span>
                  <span className="text-white/50">{tr("Minted")}</span> {config.mintedSpaces} / {config.totalSpaces}
                </span>
                <span>
                  <span className="text-white/50">{tr("Royalty")}</span> {config.royaltyBps / 100}%
                </span>
                {config.maxPerWallet > 0 && (
                  <span>
                    <span className="text-white/50">{tr("Per wallet")}</span> {config.maxPerWallet}
                  </span>
                )}
                {config.paused && <span className="text-amber-200">{tr("Minting paused")}</span>}
              </div>

              <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-2">
                {Array.from({ length: config.totalSpaces }, (_, index) => index + 1).map((id) => {
                  const space = byId.get(id);
                  const mine = ownedByMe.has(id);
                  const isSelected = selected === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelected(id)}
                      title={space ? `#${id} · ${short(space.owner.toBase58())}` : `#${id} · available`}
                      className={[
                        "aspect-square rounded-lg border text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-cyan-300/60",
                        isSelected && "ring-2 ring-cyan-300",
                        mine && "border-emerald-300/60 bg-emerald-400/20 text-emerald-100",
                        !mine && space && "border-white/10 bg-white/5 text-white/40",
                        !space && "border-cyan-300/30 bg-cyan-400/10 text-cyan-100 hover:bg-cyan-400/20",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {id}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-white/60">
                <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-cyan-400/60 align-middle" />{tr("available")}</span>
                <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-white/20 align-middle" />{tr("taken")}</span>
                <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-emerald-400/60 align-middle" />{tr("yours")}</span>
              </div>
            </>
          )}
        </section>

        <aside className="h-fit rounded-2xl border border-white/10 bg-white/5 p-4 lg:sticky lg:top-20">
          {selected === null && (
            <p className="text-sm text-white/60">{tr("Pick a number to see details.")}</p>
          )}

          {selected !== null && (
            <>
              <div className="text-lg font-semibold">{tr("Space #")}{selected}</div>
              {selectedSpace ? (
                <div className="mt-2 space-y-1 text-sm text-white/75">
                  <div>
                    {tr("Owner")} {short(selectedSpace.owner.toBase58())}
                    {ownedByMe.has(selected) && <span className="ml-1 text-emerald-300">{tr("(you)")}</span>}
                  </div>
                  {selectedSpace.name && <div>“{selectedSpace.name}”</div>}
                  <div className="text-white/50">{selectedSpace.isOpen ? tr("Open to visitors") : tr("Private")}</div>
                  <a
                    className="block text-xs text-cyan-200 underline underline-offset-4"
                    href={`https://explorer.solana.com/address/${selectedSpace.mint.toBase58()}${explorer}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {tr("NFT on explorer")}
                  </a>
                </div>
              ) : (
                <div className="mt-2 text-sm text-white/75">{tr("Available")}{config ? ` · ${formatSol(config.priceLamports)}` : ""}</div>
              )}

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/space/${selected}`)}
                  className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold hover:bg-white/10"
                >
                  {selectedSpace ? tr("Visit space") : tr("Preview space")}
                </button>

                {selectedFree && config && (
                  <>
                    {!connected && (
                      <p className="text-xs text-white/60">{tr("Connect a wallet to mint.")}</p>
                    )}
                    <button
                      type="button"
                      disabled={
                        !connected ||
                        config.paused ||
                        soldOut ||
                        perWalletReached ||
                        status.kind === "pending"
                      }
                      onClick={handleMint}
                      className="rounded-lg bg-cyan-400 px-3 py-2 text-sm font-semibold text-black transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {status.kind === "pending" && status.spaceId === selected
                        ? tr("Confirm in wallet…")
                        : `${isMainnet ? tr("Mint") : tr("Test mint")} for ${formatSol(config.priceLamports)}`}
                    </button>
                    {perWalletReached && (
                      <p className="text-xs text-amber-200">
                        {tr("This wallet already holds the maximum of")} {config.maxPerWallet}.
                      </p>
                    )}
                    <p className="text-xs leading-5 text-white/45">
                      {isMainnet
                        ? tr("Plus ~0.02 SOL network rent. Sales are final.")
                        : tr("Uses test SOL on Devnet only. A test mint does not reserve a planet in the future sale.")}
                    </p>
                  </>
                )}
              </div>

              {status.kind === "done" && status.spaceId === selected && (
                <div className="mt-4 rounded-lg border border-emerald-300/30 bg-emerald-400/10 p-3 text-xs text-emerald-100">
                  {tr("Minted.")}{" "}
                  <a
                    className="underline underline-offset-4"
                    href={`https://explorer.solana.com/tx/${status.signature}${explorer}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {tr("View transaction")}
                  </a>
                  <div className="mt-2">
                    <Link to={`/space/${selected}`} className="font-semibold underline underline-offset-4">
                      {tr("Enter your space →")}
                    </Link>
                  </div>
                </div>
              )}
              {status.kind === "error" && status.spaceId === selected && (
                <div className="mt-4 rounded-lg border border-red-300/30 bg-red-400/10 p-3 text-xs text-red-100">
                  {status.message}
                </div>
              )}
            </>
          )}

          <div className="mt-6 border-t border-white/10 pt-3 text-[11px] leading-5 text-white/40">
            {tr("Program")} {short(programId.toBase58())}{tr(". Ownership is enforced on-chain; Ekza stores only the layout.")}
            <div className="mt-2 flex gap-3">
              <Link to="/legal/terms" className="underline underline-offset-4 hover:text-white/70">{tr("Terms")}</Link>
              <Link to="/legal/privacy" className="underline underline-offset-4 hover:text-white/70">{tr("Privacy")}</Link>
              <Link to="/legal/refunds" className="underline underline-offset-4 hover:text-white/70">{tr("Refunds")}</Link>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
