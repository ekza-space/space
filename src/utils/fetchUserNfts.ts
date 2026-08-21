import { Connection, PublicKey, ParsedAccountData } from "@solana/web3.js";
import { Buffer } from "buffer";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import type { NftMetadata } from "../types/nft";
import { buildAssetUrlCandidates } from "../assets/avatarAssets";

// Metaplex Token Metadata program id for on-chain metadata
const METADATA_PROGRAM_ID = new PublicKey(
    "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
);

/** getMultipleAccounts accepts at most 100 keys per call. */
const RPC_BATCH = 100;
/** Cap concurrent metadata JSON fetches so public gateways do not 429 us. */
const JSON_CONCURRENCY = 6;

export type UserNft = {
    mint: string;
    uri: string;
    metadata?: NftMetadata;
    metadataSource?: string;
};

/** Read the `uri` string out of a raw Metaplex metadata account. */
const readMetadataUri = (accountData: Uint8Array): string | null => {
    try {
        const dataView = new DataView(accountData.buffer, accountData.byteOffset, accountData.length);
        const decoder = new TextDecoder();
        // key (1) | updateAuthority (32) | mint (32) | name | symbol | uri — strings are u32-len prefixed.
        let offset = 1 + 32 + 32;
        const readBorshString = (): string => {
            const strLen = dataView.getUint32(offset, true);
            offset += 4;
            const strBytes = accountData.slice(offset, offset + strLen);
            offset += strLen;
            return decoder.decode(strBytes).replace(/\0/g, "").trim();
        };
        readBorshString(); // name
        readBorshString(); // symbol
        return readBorshString();
    } catch {
        return null;
    }
};

async function mapWithConcurrency<T, R>(
    items: T[],
    limit: number,
    fn: (item: T) => Promise<R>
): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let next = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (next < items.length) {
            const index = next++;
            results[index] = await fn(items[index]);
        }
    });
    await Promise.all(workers);
    return results;
}

// todo: move to SDK
export async function fetchUserNFTs(
    connection: Connection,
    ownerPk: PublicKey
): Promise<UserNft[]> {
    const resp = await connection.getParsedTokenAccountsByOwner(ownerPk, {
        programId: TOKEN_PROGRAM_ID,
    });

    // Only NFTs: amount == "1" && decimals == 0
    const mints: PublicKey[] = [];
    for (const { account } of resp.value) {
        const info = (account.data as ParsedAccountData).parsed.info;
        if (info.tokenAmount.amount === "1" && info.tokenAmount.decimals === 0) {
            mints.push(new PublicKey(info.mint));
        }
    }
    if (mints.length === 0) return [];

    const metadataPdas = mints.map(
        (mint) =>
            PublicKey.findProgramAddressSync(
                [Buffer.from("metadata"), METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()],
                METADATA_PROGRAM_ID
            )[0]
    );

    // One RPC round-trip per 100 NFTs instead of one per NFT.
    const withUri: Array<{ mint: string; uri: string }> = [];
    for (let start = 0; start < metadataPdas.length; start += RPC_BATCH) {
        const slice = metadataPdas.slice(start, start + RPC_BATCH);
        const accounts = await connection.getMultipleAccountsInfo(slice);
        accounts.forEach((metaAcc, index) => {
            if (!metaAcc?.data) return;
            const uri = readMetadataUri(metaAcc.data);
            if (uri) withUri.push({ mint: mints[start + index].toString(), uri });
        });
    }

    return mapWithConcurrency(withUri, JSON_CONCURRENCY, async ({ mint, uri }) => {
        let metadata: NftMetadata | undefined;
        let metadataSource: string | undefined;
        for (const metadataUrl of buildAssetUrlCandidates(uri)) {
            try {
                const res = await fetch(metadataUrl);
                if (res.ok) {
                    metadata = (await res.json()) as NftMetadata;
                    metadataSource = metadataUrl;
                    break;
                }
            } catch {
                // try next gateway
            }
        }
        return { mint, uri, metadata, metadataSource };
    });
}
