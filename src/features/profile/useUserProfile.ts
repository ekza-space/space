import { tr } from "../../i18n";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { loadOwnedAvatars } from "@ekza/ts-sdk/avatars";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import sdk, { type UserProfile } from "../../../sdk/src";
import { decodeByteArray } from "../../utils/bytes";
import { getIpfsGateway } from "../../utils/ipfsGateway";
import { avatarHeightScaleFromTraits } from "../../engine/avatar";
import { useNetwork } from "../../config/network";
import { useEkza } from "../ekza/store";
import { useStudioAvatar } from "./useStudioAvatar";
import { usePurchasedAvatar } from "../avatar/usePurchasedAvatar";
import {
  getDefaultAvatarHeightScale,
  getDefaultAvatarUrl,
  getGuestAvatarUrl,
  shareableAvatarUrl,
  getAvatarSourcePreference,
  subscribeAvatarChange,
} from "../avatar/defaultAvatars";

type ProfileState = {
  charName: string;
  charPath: string;
  avatarHeightScale?: number;
  loading: boolean;
};

const PROFILE_CACHE_KEY = "ekza.userProfile.last";

const initialState: ProfileState = {
  charName: "",
  charPath: "",
  loading: false,
};

type CachedProfile = Partial<ProfileState> & {
  wallet?: string;
  network?: string;
};

const loadCachedProfile = (
  wallet: string,
  network: string
): ProfileState | null => {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedProfile;
    if (parsed.wallet !== wallet || parsed.network !== network) return null;
    return {
      charName: typeof parsed.charName === "string" ? parsed.charName : "",
      charPath: typeof parsed.charPath === "string" ? parsed.charPath : "",
      avatarHeightScale:
        typeof parsed.avatarHeightScale === "number"
          ? parsed.avatarHeightScale
          : undefined,
      loading: false,
    };
  } catch {
    return null;
  }
};

const saveCachedProfile = (
  profile: ProfileState,
  wallet: string,
  network: string
) => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      PROFILE_CACHE_KEY,
      JSON.stringify({
        wallet,
        network,
        charName: profile.charName,
        charPath: profile.charPath,
        avatarHeightScale: profile.avatarHeightScale,
      })
    );
  } catch {
    // localStorage can fail in private browsing or under quota pressure.
  }
};

export function useUserProfile() {
  const studio = useStudioAvatar();
  const ekza = useEkza();
  const signedIn = Boolean(ekza.account);
  const passport = usePurchasedAvatar(!studio.active && signedIn && !ekza.selected);
  const { publicKey, connected } = useWallet();
  const anchorWallet = useAnchorWallet();
  const { connection } = useConnection();
  const { network } = useNetwork();
  const [state, setState] = useState<ProfileState>(initialState);

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      if (studio.active || !signedIn || !connected || !anchorWallet || !publicKey) {
        setState(initialState);
        return;
      }

      const walletAddress = publicKey.toBase58();
      const cachedProfile = loadCachedProfile(walletAddress, network);
      setState(
        cachedProfile
          ? { ...cachedProfile, loading: true }
          : { ...initialState, loading: true }
      );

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
        let avatarHeightScale: number | undefined;

        try {
          const avatars = await loadOwnedAvatars(connection, publicKey, {
            ipfsGateway: getIpfsGateway(),
          });
          const avatar = avatars.find(
            (candidate) => candidate.mint === account.avatarMint.toString()
          );
          charPath = avatar?.modelUrl ?? "";
          avatarHeightScale = avatarHeightScaleFromTraits(avatar?.traits);

          if (!charPath) {
            console.warn("[avatar] no compatible 3d model found", {
              avatarMint: account.avatarMint?.toString?.(),
            });
          }
        } catch (metadataError) {
          console.warn("[avatar] unable to resolve avatar metadata", metadataError);
        }

        if (!cancelled) {
          const nextState = {
            charName,
            charPath,
            avatarHeightScale,
            loading: false,
          };
          saveCachedProfile(nextState, walletAddress, network);
          setState(nextState);
        }
      } catch (error) {
        // No on-chain profile (e.g. user_profile program is absent on this
        // cluster, or the wallet never created one). Fall back to a readable
        // identity so the player is never a nameless blob.
        console.warn("[avatar] no on-chain profile, using wallet fallback", error);
        if (!cancelled) {
          const nextState = cachedProfile
            ? { ...cachedProfile, loading: false }
            : {
                charName: `${walletAddress.slice(0, 4)}…${walletAddress.slice(-4)}`,
                charPath: "",
                loading: false,
              };
          setState(nextState);
        }
      }
    };

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [connected, anchorWallet, publicKey, connection, network, studio.active, signedIn]);

  // Never present an old Hub URL, wallet cache or local file while
  // signed out, including the first frame before session restoration.
  const fallbackAvatarUrl = useSyncExternalStore(
    subscribeAvatarChange,
    signedIn ? getDefaultAvatarUrl : getGuestAvatarUrl,
    getGuestAvatarUrl
  );
  const avatarSource = useSyncExternalStore(
    subscribeAvatarChange,
    getAvatarSourcePreference,
    getAvatarSourcePreference
  );
  const useProfileAvatar = signedIn && avatarSource === "profile" && Boolean(state.charPath);
  const charPath = useProfileAvatar ? state.charPath : fallbackAvatarUrl;
  const avatarHeightScale = useProfileAvatar
    ? state.avatarHeightScale
    : getDefaultAvatarHeightScale(fallbackAvatarUrl);

  if (studio.active) {
    return {
      charName: studio.manifest?.name || tr("Studio guest"),
      charPath: studio.objectUrl,
      networkAvatarUrl: studio.manifest?.sourceUrl || "",
      avatarHeightScale: undefined,
      loading: studio.loading,
      avatarSource,
      studio,
      passport,
    };
  }
  if (!ekza.account) return { ...initialState, charPath, networkAvatarUrl: charPath, avatarHeightScale, avatarSource, studio, passport };
  const displayName = ekza.account?.account.displayName || ekza.account?.account.username;
  if (ekza.selected) return { ...state, charName: displayName || "Guest",
    charPath: ekza.selected.objectUrl, networkAvatarUrl: ekza.selected.networkAvatar,
    avatarHeightScale: undefined, avatarSource, studio, passport };
  if (passport.selected) return { ...state, charName: displayName || "Guest", charPath: passport.selected.objectUrl,
    networkAvatarUrl: passport.selected.support.rendition.url, avatarHeightScale: undefined,
    avatarSource, studio, passport };
  return { ...state, charName: displayName || state.charName, charPath, networkAvatarUrl: shareableAvatarUrl(charPath), avatarHeightScale, avatarSource, studio, passport };
}
