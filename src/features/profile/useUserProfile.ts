import { useEffect, useState } from "react";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { useAnchorWallet, useWallet } from "@solana/wallet-adapter-react";
import { Connection } from "@solana/web3.js";
import sdk, { type UserProfile } from "../../../sdk/src";
import { getSolanaEndpoint } from "../../config/appConfig";
import { decodeByteArray } from "../../utils/bytes";
import { fetchUserNFTs } from "../../utils/fetchUserNfts";
import type { NftMetadata } from "../../types/nft";

type ProfileState = {
  charName: string;
  charPath: string;
  loading: boolean;
};

const initialState: ProfileState = {
  charName: "",
  charPath: "",
  loading: false,
};

function findAvatarModelUri(metadata?: NftMetadata) {
  if (!metadata) return "";

  const files = metadata.properties?.files;
  if (Array.isArray(files)) {
    const modelFile = files.find(
      (file) => file.type === "model/gltf-binary" || file.type === "model/vrm"
    );
    if (modelFile?.uri) return modelFile.uri;
  }

  return metadata.animation_url || "";
}

export function useUserProfile() {
  const { publicKey, connected } = useWallet();
  const anchorWallet = useAnchorWallet();
  const [state, setState] = useState<ProfileState>(initialState);

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      if (!connected || !anchorWallet || !publicKey) {
        setState(initialState);
        return;
      }

      setState((prev) => ({ ...prev, loading: true }));

      try {
        const connection = new Connection(getSolanaEndpoint());
        const provider = new AnchorProvider(
          connection,
          anchorWallet,
          AnchorProvider.defaultOptions()
        );
        const program = new Program<UserProfile>(
          sdk.idlJson as UserProfile,
          provider
        );
        const profiles = sdk.create(provider, program);
        const [profilePda] = profiles.getProfilePda();
        const account = await program.account.userProfile.fetch(profilePda);
        const charName = decodeByteArray(account.username);
        let charPath = "";

        try {
          const nftList = await fetchUserNFTs(connection, publicKey);
          const avatarNft = nftList.find(
            (nft) => nft.mint === account.avatarMint.toString()
          );
          charPath = findAvatarModelUri(avatarNft?.metadata);

          if (!charPath) {
            console.warn("[avatar] no compatible 3d model found", {
              avatarMint: account.avatarMint?.toString?.(),
              metadata: avatarNft?.metadata,
            });
          }
        } catch (metadataError) {
          console.warn("[avatar] unable to resolve avatar metadata", metadataError);
        }

        if (!cancelled) {
          setState({ charName, charPath, loading: false });
        }
      } catch (error) {
        console.error("[avatar] failed to load user profile", error);
        if (!cancelled) {
          setState({ ...initialState, loading: false });
        }
      }
    };

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [connected, anchorWallet, publicKey]);

  return state;
}
