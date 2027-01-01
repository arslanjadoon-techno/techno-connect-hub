type TitleRecord = {
  title?: unknown;
  raw?: { title?: unknown } | null;
} | null | undefined;

const normalizeTitle = (value: unknown): string | undefined => {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const title = String(value).trim();
  return title || undefined;
};

export function getGroupPreviewTitle(
  matchingConversation: TitleRecord,
  selectedChat: TitleRecord,
): string | undefined {
  const explicitTitle =
    normalizeTitle(matchingConversation?.title) ?? normalizeTitle(selectedChat?.raw?.title);
  if (explicitTitle) return explicitTitle;

  const selectedTitle = normalizeTitle(selectedChat?.title);
  return selectedTitle?.toLowerCase() === "group" ? undefined : selectedTitle;
}
