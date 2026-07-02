import { useEffect, useState } from "react";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { useAnchorWallet, useWallet } from "@solana/wallet-adapter-react";
import { Connection } from "@solana/web3.js";
import sdk, { type UserProfile } from "../../../sdk/src";
import { findAvatarModelUri } from "../../assets/avatarAssets";
import { getSolanaEndpoint } from "../../config/appConfig";
import { decodeByteArray } from "../../utils/bytes";
import { fetchUserNFTs } from "../../utils/fetchUserNfts";

type ProfileState = {
  charName: string;
  charPath: string;
  loading: boolean;
};

const PROFILE_CACHE_KEY = "ekza.userProfile.last";

const initialState: ProfileState = {
  charName: "",
  charPath: "",
  loading: false,
};

const loadCachedProfile = (): ProfileState => {
  if (typeof window === "undefined") return initialState;

  try {
    const raw = window.localStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return initialState;
    const parsed = JSON.parse(raw) as Partial<ProfileState>;
    return {
      charName: typeof parsed.charName === "string" ? parsed.charName : "",
      charPath: typeof parsed.charPath === "string" ? parsed.charPath : "",
      loading: false,
    };
  } catch {
    return initialState;
  }
};

const saveCachedProfile = (profile: ProfileState) => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      PROFILE_CACHE_KEY,
      JSON.stringify({
        charName: profile.charName,
        charPath: profile.charPath,
      })
    );
  } catch {
    // localStorage can fail in private browsing or under quota pressure.
  }
};

export function useUserProfile() {
  const { publicKey, connected } = useWallet();
  const anchorWallet = useAnchorWallet();
  const [state, setState] = useState<ProfileState>(() => loadCachedProfile());

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      if (!connected || !anchorWallet || !publicKey) {
        // Dev/preview: view the world without a wallet by passing an avatar CID
        // as ?avatar=<ipfs|url>. Opt-in only, so production is unaffected.
        const devAvatar =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("avatar")
            : null;
        if (devAvatar && devAvatar.trim()) {
          setState({ charName: "Guest", charPath: devAvatar.trim(), loading: false });
        } else {
          setState((prev) => ({ ...prev, loading: false }));
        }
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
          const nextState = { charName, charPath, loading: false };
          saveCachedProfile(nextState);
          setState(nextState);
        }
      } catch (error) {
        console.error("[avatar] failed to load user profile", error);
        if (!cancelled) {
          setState((prev) => ({ ...prev, loading: false }));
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
