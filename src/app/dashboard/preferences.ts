export type ViewMode = "grid" | "list";
export type HubPreferences = {
  favorites: string[];
  plays: Record<string, number>;
  view: ViewMode;
  recent: string | null;
};

const keys = {
  favorites: "toolhub_favorites", plays: "toolhub_plays", view: "toolhub_view_mode", recent: "toolhub_recent_tool",
} as const;

export const initialPreferences: HubPreferences = { favorites: [], plays: {}, view: "grid", recent: null };

export function readPreferences(storage: Pick<Storage, "getItem">): HubPreferences {
  function read(key: string) {
    try { return storage.getItem(key); } catch { return null; }
  }
  function json(key: string): unknown {
    try { return JSON.parse(read(key) ?? "null"); } catch { return null; }
  }
  const favorites = json(keys.favorites);
  const plays = json(keys.plays);
  const recent = read(keys.recent);
  return {
    favorites: Array.isArray(favorites) ? [...new Set(favorites.filter((item): item is string => typeof item === "string"))] : [],
    plays: plays && typeof plays === "object" && !Array.isArray(plays)
      ? Object.fromEntries(Object.entries(plays).filter(([, count]) => Number.isSafeInteger(count) && count > 0))
      : {},
    view: read(keys.view) === "list" ? "list" : "grid",
    recent: recent || null,
  };
}

export function savePreferences(storage: Pick<Storage, "setItem">, value: HubPreferences) {
  try {
    storage.setItem(keys.favorites, JSON.stringify(value.favorites));
    storage.setItem(keys.plays, JSON.stringify(value.plays));
    storage.setItem(keys.view, value.view);
    storage.setItem(keys.recent, value.recent ?? "");
  } catch { /* The hub still works in sessions where storage is disabled. */ }
}

export function searchKey(text: string) {
  return text.toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();
}
