import { tr } from "../../i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnchorProvider, Program, BN } from "@coral-xyz/anchor";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, Transaction } from "@solana/web3.js";
import idl from "./idl.json";
import type { SolanaEkzaSpace } from "./types";
import { EkzaSpaceClient } from "./client";
import { SPACE_PROGRAM_ID } from "./config";

export type SpaceConfigView = {
  authority: PublicKey;
  treasury: PublicKey;
  collectionMint: PublicKey;
  totalSpaces: number;
  mintedSpaces: number;
  priceLamports: bigint;
  royaltyBps: number;
  maxPerWallet: number;
  paused: boolean;
  baseUri: string;
};

export type SpaceView = {
  spaceId: number;
  mint: PublicKey;
  owner: PublicKey;
  name: string;
  spaceConfigUri: string;
  isOpen: boolean;
  editors: PublicKey[];
};

const toConfigView = (raw: any): SpaceConfigView => ({
  authority: raw.authority,
  treasury: raw.treasury,
  collectionMint: raw.collectionMint,
  totalSpaces: Number(raw.totalSpaces),
  mintedSpaces: Number(raw.mintedSpaces),
  priceLamports: BigInt((raw.priceLamports as BN).toString()),
  royaltyBps: Number(raw.royaltyBps),
  maxPerWallet: Number(raw.maxPerWallet),
  paused: Boolean(raw.paused),
  baseUri: String(raw.baseUri ?? ""),
});

const toSpaceView = (raw: any): SpaceView => ({
  spaceId: Number(raw.spaceId),
  mint: raw.mint,
  owner: raw.owner,
  name: String(raw.name ?? ""),
  spaceConfigUri: String(raw.spaceConfigUri ?? ""),
  isOpen: Boolean(raw.isOpen),
  editors: (raw.editors ?? []) as PublicKey[],
});

/**
 * Read-only program handle that works without a connected wallet, plus a
 * wallet-bound client for writes when one is connected.
 */
export function useSpaceProgram() {
  const { connection } = useConnection();
  const anchorWallet = useAnchorWallet();
  const { publicKey, sendTransaction } = useWallet();

  const readProgram = useMemo(() => {
    const dummy = {
      publicKey: PublicKey.default,
      signTransaction: async (tx: any) => tx,
      signAllTransactions: async (txs: any) => txs,
    };
    const provider = new AnchorProvider(connection, dummy as any, {
      commitment: "confirmed",
    });
    return new Program(idl as any, provider) as Program<SolanaEkzaSpace>;
  }, [connection]);

  const readClient = useMemo(
    () =>
      new EkzaSpaceClient(
        { wallet: { publicKey: PublicKey.default } },
        readProgram
      ),
    [readProgram]
  );

  const writeClient = useMemo(() => {
    if (!anchorWallet) return null;
    const provider = new AnchorProvider(connection, anchorWallet, {
      commitment: "confirmed",
    });
    const program = new Program(idl as any, provider) as Program<SolanaEkzaSpace>;
    return new EkzaSpaceClient(provider, program);
  }, [anchorWallet, connection]);

  const fetchConfig = useCallback(async (): Promise<SpaceConfigView | null> => {
    const raw = await readProgram.account.config.fetchNullable(readClient.configPda);
    return raw ? toConfigView(raw) : null;
  }, [readClient, readProgram]);

  const fetchSpace = useCallback(
    async (spaceId: number): Promise<SpaceView | null> => {
      const raw = await readProgram.account.space.fetchNullable(
        readClient.getSpacePda(spaceId)
      );
      return raw ? toSpaceView(raw) : null;
    },
    [readClient, readProgram]
  );

  const fetchAllSpaces = useCallback(async (): Promise<SpaceView[]> => {
    const all = await readProgram.account.space.all();
    return all.map((entry) => toSpaceView(entry.account)).sort((a, b) => a.spaceId - b.spaceId);
  }, [readProgram]);

  /** Mint `spaceId` with the connected wallet. Returns the tx signature. */
  const mintSpace = useCallback(
    async (spaceId: number): Promise<{ signature: string; mint: PublicKey }> => {
      if (!writeClient || !publicKey) throw new Error(tr("Connect a wallet first."));
      const { tx, mintKp } = await writeClient.buildMintSpaceTx(spaceId, publicKey);
      const signature = await sendTransaction(tx as Transaction, connection, {
        signers: [mintKp],
      });
      await connection.confirmTransaction(signature, "confirmed");
      return { signature, mint: mintKp.publicKey };
    },
    [connection, publicKey, sendTransaction, writeClient]
  );

  const updateSpaceSettings = useCallback(
    async (
      spaceId: number,
      args: { name?: string | null; spaceConfigUri?: string | null; isOpen?: boolean | null; addEditor?: PublicKey | null; removeEditor?: PublicKey | null }
    ) => {
      if (!writeClient) throw new Error(tr("Connect a wallet first."));
      await writeClient.updateSpaceSettings(spaceId, args);
    },
    [writeClient]
  );

  return {
    programId: SPACE_PROGRAM_ID,
    configPda: readClient.configPda,
    fetchConfig,
    fetchSpace,
    fetchAllSpaces,
    mintSpace,
    updateSpaceSettings,
    canWrite: Boolean(writeClient),
  };
}

/** Polls one space's on-chain record. */
export function useSpace(spaceId: number | null) {
  const { fetchSpace } = useSpaceProgram();
  const [space, setSpace] = useState<SpaceView | null>(null);
  const [loading, setLoading] = useState(false);
  const [minted, setMinted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reloadRef = useRef(0);

  const reload = useCallback(() => {
    reloadRef.current += 1;
    setLoading(true);
  }, []);

  useEffect(() => {
    if (!spaceId) {
      setSpace(null);
      setMinted(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchSpace(spaceId)
      .then((result) => {
        if (cancelled) return;
        setSpace(result);
        setMinted(Boolean(result));
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchSpace, spaceId, reloadRef.current]);

  return { space, minted, loading, error, reload };
}
