import { tr } from "../i18n";
import { useEffect, useState } from "react";
import { fetchCatalog, type ExperienceRelease } from "./releases";

export function catalogUrl() {
  return new URL(`${import.meta.env.BASE_URL}experiences/catalog.json`, window.location.origin).href;
}

export function useExperienceCatalog() {
  const [entries, setEntries] = useState<ExperienceRelease[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let current: AbortController | undefined;
    async function refresh() {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      try {
        const { entries: releases } = await fetchCatalog(catalogUrl(), controller.signal);
        if (controller.signal.aborted) return;
        setEntries(releases.filter((release) => release.listed).map((release) =>
          release.id === "computronium" && release.title === "Компьютрониум · Первая привычка"
            ? { ...release, title: tr("Компьютрониум · Первая привычка") }
            : release
        ));
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        setEntries([]);
        setError(err instanceof Error ? err.message : tr("Каталог игр недоступен."));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void refresh();
    // Returning from a publisher tab should show newly installed releases.
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      current?.abort();
    };
  }, []);
  return { entries, error, loading };
}
