export const searchGroups = ["Pages", "Projects", "Tasks", "Members", "Departments", "Companies", "Contacts"] as const;
export type SearchGroup = typeof searchGroups[number];
export type SearchItem = {
  id: string;
  group: SearchGroup;
  title: string;
  detail?: string;
  /** Matched but not shown, such as a contact's email address. */
  keywords?: string[];
  url: string;
  /** Finished work stays findable below work that is still open. */
  closed?: boolean;
};

const GROUP_LIMIT = 6;

/** Ignore case and accents, and match Norwegian letters typed on another keyboard layout. */
export function searchable(text: string) {
  return text.toLowerCase().replace(/[æø]/g, letter => letter === "æ" ? "ae" : "o")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function rank(title: string, query: string, words: string[]) {
  if (title === query) return 0;
  if (title.startsWith(query)) return 1;
  const parts = title.split(/[^\p{L}\p{N}]+/u);
  if (words.every(word => parts.some(part => part.startsWith(word)))) return 2;
  return words.every(word => title.includes(word)) ? 3 : 4;
}

/** Every word must match. An empty search lists the pages as shortcuts. */
export function searchItems(items: SearchItem[], input: string, limit = GROUP_LIMIT) {
  const query = searchable(input).trim();
  const words = query.split(/\s+/).filter(Boolean);
  const matches = items.flatMap(item => {
    if (!words.length) return item.group === "Pages" ? [{ item, score: 0 }] : [];
    const title = searchable(item.title);
    const text = [title, ...[item.detail ?? "", ...(item.keywords ?? [])].map(searchable)].join("\n");
    return words.every(word => text.includes(word)) ? [{ item, score: rank(title, query, words) }] : [];
  });
  return searchGroups.flatMap(group => {
    const found = matches.filter(match => match.item.group === group);
    // Pages keep their sidebar order until something is typed.
    if (words.length) found.sort((a, b) =>
      Number(a.item.closed ?? false) - Number(b.item.closed ?? false) || a.score - b.score || a.item.title.localeCompare(b.item.title, "nb"));
    const shown = words.length ? found.slice(0, limit) : found;
    return shown.length ? [{ group, items: shown.map(match => match.item) }] : [];
  });
}
