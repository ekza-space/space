import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  resolveDevnetEndpoint,
  resolveSupportedNetwork,
  SUPPORTED_SOLANA_NETWORK,
} from "../../src/config/networkPolicy";

describe("Solana release network policy", () => {
  it("resets stale mainnet and testnet choices to devnet", () => {
    assert.deepEqual(resolveSupportedNetwork("mainnet-beta", "devnet"), {
      network: "devnet",
      blockedNetwork: "mainnet-beta",
    });
    assert.deepEqual(resolveSupportedNetwork("testnet"), {
      network: "devnet",
      blockedNetwork: "testnet",
    });
    assert.equal(SUPPORTED_SOLANA_NETWORK, "devnet");
  });

  it("accepts devnet without showing an unavailable-network notice", () => {
    assert.deepEqual(resolveSupportedNetwork("devnet", "mainnet-beta"), {
      network: "devnet",
      blockedNetwork: null,
    });
  });

  it("never reuses a legacy mainnet RPC behind the devnet label", () => {
    const publicDevnetEndpoint = "https://api.devnet.solana.com";
    assert.equal(
      resolveDevnetEndpoint({
        publicDevnetEndpoint,
      }),
      publicDevnetEndpoint
    );
    assert.equal(
      resolveDevnetEndpoint({
        devnetOverride: "https://dedicated-devnet.example.invalid",
        publicDevnetEndpoint,
      }),
      "https://dedicated-devnet.example.invalid"
    );
  });
});
