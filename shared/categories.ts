export const CATEGORIES = ["Groceries", "Dining", "Transport", "Shopping", "Health", "Entertainment", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

/** Keyword table for auto-suggestion. Matched case-insensitively as whole words. */
const KEYWORDS: ReadonlyArray<readonly [Exclude<Category, "Other">, readonly string[]]> = [
  ["Groceries", ["fairprice", "ntuc", "giant", "cold storage", "sheng siong", "don don donki", "donki"]],
  ["Dining", [
    "mcdonald", "mcdonalds", "kfc", "starbucks", "toast box", "ya kun", "subway", "kopitiam", "food",
    // Task 5 live scans: restaurant bills were suggested as Other. A service charge line is a strong hint of a sit-down meal (a suggestion; the user can change it).
    "restaurant", "bistro", "swensen", "swensens", "service charge", "svc chg",
  ]],
  ["Transport", ["grab", "gojek", "comfort", "comfortdelgro", "taxi", "mrt", "simplygo", "shell", "esso", "caltex"]],
  ["Health", ["guardian", "watsons", "unity", "clinic", "pharmacy"]],
  ["Entertainment", ["golden village", "gv", "shaw", "cathay", "netflix", "spotify"]],
  ["Shopping", ["uniqlo", "ikea", "popular", "daiso", "courts", "challenger", "mustafa"]],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const MATCHERS = KEYWORDS.map(
  ([category, words]) => [category, new RegExp(`\\b(?:${words.map(escape).join("|")})\\b`, "i")] as const,
);

function match(text: string): Category | null {
  for (const [category, re] of MATCHERS) if (re.test(text)) return category;
  return null;
}

/** Suggests a category from the merchant first, then item names; "Other" if nothing matches. */
export function suggestCategory(merchant: string | null, itemNames: string[]): Category {
  return (merchant ? match(merchant) : null) ?? match(itemNames.join(" \n ")) ?? "Other";
}
