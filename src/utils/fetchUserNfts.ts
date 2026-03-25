// @ts-nocheck
import { Connection, PublicKey, ParsedAccountData } from "@solana/web3.js";
import { Buffer } from "buffer";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { NftMetadata } from "../types/nft";
import { getIpfsGateway } from "./ipfsGateway";

// Metaplex Token Metadata program id for on-chain metadata
const METADATA_PROGRAM_ID = new PublicKey(
    "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
);

const IPFS_GATEWAYS = [
    getIpfsGateway(),
    "https://cloudflare-ipfs.com/ipfs/",
].filter((g, i, arr) => Boolean(g) && arr.indexOf(g) === i);

const normalizeIpfsPath = (value: string) => {
    let next = value.trim();
    if (next.startsWith("ipfs://")) {
        next = next.slice("ipfs://".length);
    }
    if (next.startsWith("/")) {
        next = next.slice(1);
    }
    if (next.startsWith("ipfs/")) {
        next = next.slice("ipfs/".length);
    }
    if (next.startsWith("/")) {
        next = next.slice(1);
    }
    return next;
};

const buildMetadataUrls = (uri: string) => {
    const trimmed = uri.trim();
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        return [trimmed];
    }
    if (trimmed.startsWith("ar://")) {
        return [`https://arweave.net/${trimmed.slice("ar://".length)}`];
    }
    const ipfsPath = normalizeIpfsPath(trimmed);
    return IPFS_GATEWAYS.map((gateway) =>
        gateway.endsWith("/") ? `${gateway}${ipfsPath}` : `${gateway}/${ipfsPath}`
    );
};

// todo: move to SDK
export async function fetchUserNFTs(
    connection: Connection,
    ownerPk: PublicKey
): Promise<Array<{ mint: string; uri: string; metadata?: NftMetadata; metadataSource?: string }>> {
    const resp = await connection.getParsedTokenAccountsByOwner(ownerPk, {
        programId: TOKEN_PROGRAM_ID,
    });
    const decoder = new TextDecoder();
    const results: Array<{
        mint: string;
        uri: string;
        metadata?: NftMetadata;
        metadataSource?: string;
    }> = [];

    for (const { account } of resp.value) {
        const data = account.data as ParsedAccountData;
        const info = data.parsed.info;
        // Only NFTs: amount == "1" && decimals == 0
        if (info.tokenAmount.amount === "1" && info.tokenAmount.decimals === 0) {
            const mintPubkey = new PublicKey(info.mint);

            // Derive the metadata PDA
            const [metadataPda] = PublicKey.findProgramAddressSync(
                [
                    Buffer.from("metadata"),
                    METADATA_PROGRAM_ID.toBuffer(),
                    mintPubkey.toBuffer(),
                ],
                METADATA_PROGRAM_ID
            );

            // Fetch on-chain metadata account
            const metaAcc = await connection.getAccountInfo(metadataPda);
            if (metaAcc?.data) {
                const accountData = metaAcc.data;
                // ---------------- Decode metadata URI (Borsh layout) ----------------
                // Metaplex Metadata uses variable‑length strings prefixed with a
                // little‑endian u32 length. The layout is:
                // key (1) | updateAuthority (32) | mint (32) | name (str) | symbol (str) | uri (str) | ...
                const dataView = new DataView(accountData.buffer, accountData.byteOffset, accountData.length);
                let offset = 1 + 32 + 32; // Skip key, updateAuthority, mint

                const readBorshString = (): string => {
                    const strLen = dataView.getUint32(offset, true); // little‑endian u32
                    offset += 4;
                    const strBytes = accountData.slice(offset, offset + strLen);
                    offset += strLen;
                    return decoder.decode(strBytes).replace(/\0/g, "").trim();
                };

                // Skip name and symbol; we only need the URI
                readBorshString(); // name
                readBorshString(); // symbol
                const uri = readBorshString();

                // Fetch metadata JSON (try multiple gateways if needed)
                let metadata: NftMetadata | undefined = undefined;
                let metadataSource: string | undefined = undefined;
                const metadataUrls = buildMetadataUrls(uri);
                for (const metadataUrl of metadataUrls) {
                    try {
                        const res = await fetch(metadataUrl);
                        if (res.ok) {
                            metadata = await res.json() as NftMetadata;
                            metadataSource = metadataUrl;
                            break;
                        }
                    } catch (e) {
                        // swallow and try next gateway
                    }
                }
                results.push({ mint: mintPubkey.toString(), uri, metadata, metadataSource });
            }
        }
    }
    return results;
}