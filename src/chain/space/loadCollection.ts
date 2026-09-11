export type SpaceCollectionResult<Config, Space> =
  | { config: null; spaces: Space[] }
  | { config: Config; spaces: Space[] };

/**
 * Read the singleton config before the more expensive account catalogue.
 * A missing config is a valid on-chain result and must not be overwritten by
 * a getProgramAccounts transport error from a request we did not need.
 */
export async function loadSpaceCollection<Config, Space>(
  fetchConfig: () => Promise<Config | null>,
  fetchSpaces: () => Promise<Space[]>
): Promise<SpaceCollectionResult<Config, Space>> {
  const config = await fetchConfig();
  if (config === null) return { config: null, spaces: [] };
  return { config, spaces: await fetchSpaces() };
}
