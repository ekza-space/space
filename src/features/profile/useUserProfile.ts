import { useEffect, useState, useSyncExternalStore } from "react";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { loadOwnedAvatars } from "@ekza/stellar-sdk/avatars";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import sdk, { type UserProfile } from "../../../sdk/src";
import { decodeByteArray } from "../../utils/bytes";
import { getIpfsGateway } from "../../utils/ipfsGateway";
import { getDefaultAvatarUrl, subscribeAvatarChange } from "../avatar/defaultAvatars";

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
  const { connection } = useConnection();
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
          const avatars = await loadOwnedAvatars(connection, publicKey, {
            ipfsGateway: getIpfsGateway(),
          });
          const avatar = avatars.find(
            (candidate) => candidate.mint === account.avatarMint.toString()
          );
          charPath = avatar?.modelUrl ?? "";

          if (!charPath) {
            console.warn("[avatar] no compatible 3d model found", {
              avatarMint: account.avatarMint?.toString?.(),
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
        // No on-chain profile (e.g. user_profile program is absent on this
        // cluster, or the wallet never created one). Fall back to a readable
        // identity so the player is never a nameless blob.
        console.warn("[avatar] no on-chain profile, using wallet fallback", error);
        if (!cancelled) {
          const base58 = publicKey.toBase58();
          const nextState = {
            charName: `${base58.slice(0, 4)}…${base58.slice(-4)}`,
            charPath: "",
            loading: false,
          };
          saveCachedProfile(nextState);
          setState(nextState);
        }
      }
    };

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [connected, anchorWallet, publicKey, connection]);

  // No NFT avatar (and no ?avatar= dev override, which already sets a
  // non-empty charPath above) — fall back to a bundled default, a persisted
  // custom VRM URL, or this session's locally-picked VRM file, so the world
  // is never a nameless orange sphere. Subscribed (not just read live) so a
  // pick made in the picker applies immediately, including a local-file
  // override which can't survive the picker's usual reload-to-apply flow.
  const fallbackAvatarUrl = useSyncExternalStore(
    subscribeAvatarChange,
    getDefaultAvatarUrl,
    getDefaultAvatarUrl
  );
  const charPath = state.charPath || fallbackAvatarUrl;

  return { ...state, charPath };
}
