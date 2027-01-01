import { getBuddyName } from "../chatHealper";
import { MENTION_ALL_LABEL } from "../ChatSystemUtils";

type RecordValue = Record<string, any>;

// Links, emails and mentions come first, so underscores inside them are not read as italics.
const URL_SOURCE = "(?:https?://|www\\.)[^\\s<]*[^\\s<.,!?;:'\"*]";
const EMAIL_SOURCE = "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}";
const FORMAT_SOURCE = [
  "\\*\\*[^*\\n]+\\*\\*",
  "(?<![A-Za-z0-9])__[^_\\n]+__(?![A-Za-z0-9])",
  "\\*[^*\\n]+\\*",
  "(?<![A-Za-z0-9])_[^_\\n]+_(?![A-Za-z0-9])",
].join("|");

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const LINK_CLASS = "text-primary underline underline-offset-2";

export default function MessageText({
  text,
  mentionableUsers = [],
}: {
  text: string;
  mentionableUsers?: RecordValue[];
}) {
  // Longest first, so "@Ravi Kumar" wins over "@Ravi"
  const labels = [MENTION_ALL_LABEL, ...mentionableUsers.map((user) => getBuddyName(user))]
    .filter(Boolean)
    .map(String)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);
  const mentionSource = labels.length
    ? `@(?:${labels.join("|")})(?=\\s|$|[.,!?;:*_])`
    : null;
  const pattern = new RegExp(
    `(${[URL_SOURCE, EMAIL_SOURCE, mentionSource, FORMAT_SOURCE].filter(Boolean).join("|")})`,
    "g",
  );
  const isMention = mentionSource ? new RegExp(`^${mentionSource}`) : null;

  const inner = (value: string) => (
    <MessageText text={value} mentionableUsers={mentionableUsers} />
  );

  return (
    <>
      {String(text || "")
        .split(pattern)
        .map((part, index) => {
          // Even positions are plain text, odd positions are matches
          if (index % 2 === 0) return part;
          if (/^(https?:\/\/|www\.)/.test(part))
            return (
              <a
                key={index}
                href={part.startsWith("www.") ? `https://${part}` : part}
                target="_blank"
                rel="noreferrer"
                className={LINK_CLASS}
              >
                {part}
              </a>
            );
          if (isMention?.test(part))
            return (
              <span key={index} className="font-semibold text-primary">
                {part}
              </span>
            );
          if (part.startsWith("**") || part.startsWith("__"))
            return <strong key={index}>{inner(part.slice(2, -2))}</strong>;
          if (part.startsWith("*") && part.endsWith("*"))
            return <em key={index}>{inner(part.slice(1, -1))}</em>;
          if (part.startsWith("_") && part.endsWith("_"))
            return <em key={index}>{inner(part.slice(1, -1))}</em>;
          return (
            <a key={index} href={`mailto:${part}`} className={LINK_CLASS}>
              {part}
            </a>
          );
        })}
    </>
  );
}