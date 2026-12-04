"use client";

import { useEffect, useState } from "react";
import { getApiBaseUrl } from "../api/apiConfig";

/**
 * ADM-02 — the Reading lessons an admin has hidden. The Reading catalogue is
 * authored data bundled with the site, so a hide cannot remove a lesson from
 * the bundle; the list page asks the API which slugs to leave out instead.
 * Read fresh on every visit (no-store), so a hide shows without a rebuild.
 * If the API cannot be reached nothing is hidden: the list behaves as before,
 * and the API still refuses to start an attempt on a hidden lesson.
 */
export function useHiddenReadingSlugs(): ReadonlySet<string> {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    fetch(`${getApiBaseUrl()}/api/v1/content/hidden-reading`, { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<{ slugs: string[] }>) : null))
      .then((body) => {
        if (!cancelled && body) setHidden(new Set(body.slugs));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return hidden;
}
