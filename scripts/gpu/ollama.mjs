// The caller selects the model and timeout. No prompt, provider credentials
// or generation options are needed to check an installed Ollama build.
function remote(info) {
  return [info, info?.details].some(
    (row) =>
      row &&
      (row.remote_host ||
        row.remote_model ||
        row.cloud ||
        [row.name, row.model, row.parent_model].some((value) => /cloud/i.test(value))),
  );
}

export async function inspectLocalModel({ origin, model, digest, signal, request = fetch }) {
  const url = new URL(origin);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw Error("Use a local Ollama daemon.");

  const options = { redirect: "error", signal };
  const tags = await request(new URL("/api/tags", url), options);
  if (!tags.ok) throw Error("Local Ollama unavailable.");
  const { models } = await tags.json();
  const matches = Array.isArray(models) ? models.filter((item) => item?.name === model) : [];
  const [tag] = matches;
  if (
    matches.length !== 1 ||
    remote(tag) ||
    !(tag.size > 0) ||
    typeof tag.digest !== "string" ||
    !/^[a-f0-9]{64}$/.test(tag.digest) ||
    (digest !== undefined && tag.digest !== digest)
  )
    throw Error("Expected an approved installed local model.");

  const show = await request(new URL("/api/show", url), {
    ...options,
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model }),
  });
  if (!show.ok) throw Error("Local model unavailable.");
  const info = await show.json();
  if (remote(info) || !Array.isArray(info?.capabilities) || !info.capabilities.includes("completion"))
    throw Error("Expected local text generation.");
  return { digest: tag.digest, details: info.details };
}
