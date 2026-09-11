import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { describe, it } from "node:test";
import { loadStudioAvatar, parseStudioLaunch, validateStudioManifest } from "../../src/features/profile/studioAvatar";

const avatarId = "ed6dfe29-06f2-4e13-93b6-6e508c39746b";
const revisionId = "886a5e73-c6be-4f51-95a3-43d6aee7c0e6";
const apiBase = "https://registry.example/mirror/v1/studio";
const launch = { avatarId, apiBase };

function fixture() {
  const bytes = Buffer.alloc(24);
  bytes.writeUInt32LE(0x46546c67, 0);
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  const sha = createHash("sha256").update(bytes).digest("hex");
  const manifest = {
    avatarId, name: "Demo avatar", license: "CC0", attribution: "Demo artist",
    currentRevisionId: revisionId,
    revision: {
      revisionId, status: "published", sourceSha256: sha, sourceSizeBytes: bytes.length,
      sourceUrl: `${apiBase}/assets/${sha}/source`,
    },
  };
  return { bytes, manifest };
}

describe("Studio avatar launch", () => {
  it("leaves ordinary Space launches unchanged", () => {
    assert.equal(parseStudioLaunch("?avatar=existing-model"), null);
  });
  it("preserves a reverse-proxy prefix and accepts explicit local demo servers", () => {
    const params = new URLSearchParams({ studioAvatar: avatarId, studioApi: `${apiBase}/` });
    assert.deepEqual(parseStudioLaunch(params.toString()), launch);
    params.set("studioApi", "http://192.168.1.10:8000/v1/studio");
    assert.equal(parseStudioLaunch(params.toString())?.apiBase, "http://192.168.1.10:8000/v1/studio");
  });
  it("rejects incomplete links, public HTTP and credential-bearing API URLs", () => {
    assert.throws(() => parseStudioLaunch(`?studioAvatar=${avatarId}`), /incomplete/);
    for (const studioApi of ["http://example.com/v1/studio", "https://user:pass@example.com/v1/studio",
      "javascript:alert(1)", `${apiBase}?token=secret`, `${apiBase}#fragment`, "https://example.com/other"]) {
      assert.throws(() => parseStudioLaunch(new URLSearchParams({ studioAvatar: avatarId, studioApi }).toString()));
    }
  });
});

describe("approved Studio manifests", () => {
  it("resolves the current approved revision and attribution", () => {
    const { manifest } = fixture();
    assert.equal(validateStudioManifest(manifest, launch).revisionId, revisionId);
    assert.equal(validateStudioManifest(manifest, launch).attribution, "Demo artist");
  });
  it("refuses drafts, another avatar and stale revisions", () => {
    const { manifest } = fixture();
    assert.throws(() => validateStudioManifest({ ...manifest, avatarId: revisionId }, launch), /not currently published/);
    assert.throws(() => validateStudioManifest({ ...manifest, currentRevisionId: null }, launch), /not currently published/);
    assert.throws(() => validateStudioManifest({ ...manifest, revision: { ...manifest.revision, status: "review" } }, launch), /not currently published/);
  });
  it("refuses arbitrary URLs, oversized models and missing checksums", () => {
    const { manifest } = fixture();
    for (const sourceUrl of ["https://other.example/model.vrm", `${apiBase}/revisions/${revisionId}/files/source`,
      `${manifest.revision.sourceUrl}?token=x`, "blob:fake", "file:///tmp/model.vrm"]) {
      assert.throws(() => validateStudioManifest({ ...manifest, revision: { ...manifest.revision, sourceUrl } }, launch));
    }
    for (const sourceSizeBytes of [0, 1.5, 80 * 1024 * 1024]) {
      assert.throws(() => validateStudioManifest({ ...manifest, revision: { ...manifest.revision, sourceSizeBytes } }, launch));
    }
    assert.throws(() => validateStudioManifest({ ...manifest, revision: { ...manifest.revision, sourceSha256: null } }, launch));
  });
});

describe("Studio verified downloads", () => {
  it("downloads anonymously, verifies the bytes, and returns the exact local model", async () => {
    const { manifest, bytes } = fixture();
    const urls: string[] = [];
    const fetcher = (async (url: string | URL | Request, options?: RequestInit) => {
      urls.push(String(url));
      assert.equal(options?.credentials, "omit");
      assert.equal(options?.redirect, "error");
      return urls.length === 1 ? Response.json(manifest) : new Response(bytes);
    }) as typeof fetch;
    const result = await loadStudioAvatar(launch, new AbortController().signal, fetcher, webcrypto as unknown as Crypto);
    assert.deepEqual(Buffer.from(await result.blob.arrayBuffer()), bytes);
    assert.deepEqual(urls, [`${apiBase}/catalog/${avatarId}`, manifest.revision.sourceUrl]);
  });
  it("refuses corrupt, incomplete or oversized downloads", async () => {
    const { manifest, bytes } = fixture();
    const corrupt = Buffer.from(bytes);
    corrupt[23] = 1;
    for (const [body, expected] of [[corrupt, /checksum/], [bytes.subarray(0, 20), /incomplete/],
      [Buffer.concat([bytes, bytes]), /allowed size/]] as const) {
      let calls = 0;
      const fetcher = (async () => ++calls === 1 ? Response.json(manifest) : new Response(body)) as typeof fetch;
      await assert.rejects(loadStudioAvatar(launch, new AbortController().signal, fetcher, webcrypto as unknown as Crypto), expected);
    }
  });
  it("does not download an unpublished avatar", async () => {
    let calls = 0;
    const fetcher = (async () => { calls++; return new Response(null, { status: 404 }); }) as typeof fetch;
    await assert.rejects(loadStudioAvatar(launch, new AbortController().signal, fetcher, webcrypto as unknown as Crypto), /no longer published/);
    assert.equal(calls, 1);
  });
  it("gives an actionable error if the page lacks secure-context hashing", async () => {
    await assert.rejects(loadStudioAvatar(launch, new AbortController().signal, fetch, {} as Crypto), /HTTPS or localhost/);
  });
});
