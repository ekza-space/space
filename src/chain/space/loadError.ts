import { tr } from "../../i18n";
const errorText = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : String(error ?? "");
};

/** Public copy for chain transport failures; raw RPC JSON stays in the console. */
export function spaceCollectionLoadErrorMessage(error: unknown): string {
  const raw = errorText(error);
  if (/\b403\b|access forbidden|forbidden/i.test(raw)) {
    return tr("Solana Devnet refused the RPC request. This is not a collection initialisation result; please retry.");
  }
  if (/\b429\b|too many requests|rate.?limit/i.test(raw)) {
    return tr("Solana Devnet is busy right now. Please wait a moment and retry.");
  }
  return tr("Could not load the collection from Solana Devnet. Please retry.");
}
