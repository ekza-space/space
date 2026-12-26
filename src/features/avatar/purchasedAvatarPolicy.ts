import { tr } from "../../i18n";
/** The renderer profiles accepted by this Space integration, not file extensions. */
type SupportShape = {
  projectId: string; platform: string; profile: string; status: string;
  rendition: { format: string; sha256: string };
};
export function isSpaceSupport(support: SupportShape): boolean {
  return support.projectId === "ekza-space" && support.status === "approved" &&
    support.platform === "universal" && (
      (support.profile === "vrm-humanoid-v0" && support.rendition.format === "vrm0") ||
      (support.profile === "vrm-humanoid-v1" && support.rendition.format === "vrm1")
    );
}

export function assertSpaceGrant(
  grant: { wallet: string; avatarId: string; mint: string; expiresAt: string; support: SupportShape },
  expected: { wallet: string; avatarId: string; mint: string },
  now = Date.now(),
): void {
  if (grant.wallet !== expected.wallet || grant.avatarId !== expected.avatarId || grant.mint !== expected.mint) {
    throw new Error(tr("The avatar authorization did not match this selection."));
  }
  if (!Number.isFinite(Date.parse(grant.expiresAt)) || Date.parse(grant.expiresAt) <= now) {
    throw new Error(tr("The avatar authorization expired. Choose the avatar again."));
  }
  if (!isSpaceSupport(grant.support)) throw new Error(tr("This model version is not supported by this Space renderer."));
}
