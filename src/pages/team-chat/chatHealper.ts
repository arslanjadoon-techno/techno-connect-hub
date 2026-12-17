export type ChatRecord = Record<string, any>;
export type ChatId = string | number;
export interface ChatAvailability {
  label: string;
  color: string;
}
export type ChatPresenceStatus =
  | "available"
  | "busy"
  | "do_not_disturb"
  | "away"
  | "offline";

export const CHAT_PRESENCE_UPDATED_EVENT = "chat:presence-updated";
export const CHAT_MUTE_UPDATED_EVENT = "chat:mute-updated";
export const CHAT_MESSAGE_DELETED_EVENT = "chat:message-deleted";
export const CHAT_NOTIFICATIONS_CHANGED_EVENT = "chat:notifications-changed";
export interface ChatAttachment extends ChatRecord {
  id: ChatId;
  name: string;
  url: string;
  downloadUrl?: string;
  contentType?: string;
}
export interface NormalizedMessage extends ChatRecord {
  id: ChatId;
  text: string;
  sentAt: string;
  authorId: string;
}

export const normalizePresence = (value: unknown): ChatPresenceStatus => {
  const status = String(value || "")
    .trim()
    .toLowerCase();
  if (status === "online" || status === "active" || status === "available") return "available";
  if (status === "dnd" || status === "do not disturb" || status === "do_not_disturb") {
    return "do_not_disturb";
  }
  if (status === "busy") return "busy";
  if (status === "away") return "away";
  if (status === "offline") return "offline";
  return "available";
};
export const getArrayPayload = (payload: unknown): ChatRecord[] => {
  let current: unknown = payload;
  const arrayKeys = [
    "data",
    "items",
    "results",
    "buddies",
    "users",
    "contacts",
    "channels",
    "groups",
    "conversations",
    "chats",
    "list",
  ];

  for (let depth = 0; depth < 4; depth += 1) {
    if (Array.isArray(current)) return current as ChatRecord[];
    if (!current || typeof current !== "object") return [];

    const record = current as ChatRecord;
    const arrayValue = arrayKeys.find((key) => Array.isArray(record[key]));
    if (arrayValue) return record[arrayValue] as ChatRecord[];

    current = record.data ?? record.result ?? record.payload;
  }

  return [];
};
// End of chat helper exports.
const relatedUserRecords = (buddy: ChatRecord | null | undefined): ChatRecord[] =>
  [buddy, buddy?.user, buddy?.profile, buddy?.sender, buddy?.participant].filter(
    (record): record is ChatRecord => Boolean(record && typeof record === "object"),
  );

export const getBuddyEmail = (buddy: ChatRecord | null | undefined): string => {
  for (const record of relatedUserRecords(buddy)) {
    const email =
      record.email ||
      record.email_id ||
      record.provider_email ||
      record.providerEmail ||
      record.userName ||
      record.username ||
      record.login ||
      record.mailid ||
      record.primary_email ||
      record.emailid;
    if (email) return String(email).trim();
  }
  return "";
};

export const getBuddySendId = (buddy: ChatRecord | null | undefined): ChatId => {
  for (const record of relatedUserRecords(buddy)) {
    const id = record.appUserId || record.app_user_id || record.userId || record.user_id || record.id;
    if (id != null && String(id).trim() !== "") return id;
  }
  return getBuddyEmail(buddy);
};

export const getBuddyName = (buddy: ChatRecord | null | undefined): string => {
  const candidates: unknown[] = [];
  relatedUserRecords(buddy).forEach((record) => {
    candidates.push(
      record.display_name,
      record.displayName,
      record.provider_display_name,
      record.providerDisplayName,
      record.userName,
      record.username,
      record.user_name,
      record.full_name,
      record.fullName,
      record.name,
    );

    const firstName = record.first_name || record.firstName || record.givenName;
    const lastName = record.last_name || record.lastName || record.surname;
    const combinedName = [firstName, lastName].filter(Boolean).join(" ").trim();
    if (combinedName) candidates.push(combinedName);
  });

  const name = candidates.find((value) => {
    const text = String(value || "").trim();
    return (
      text &&
      text.toLowerCase() !== "chat user" &&
      !/^\d+$/.test(text) &&
      !/^[0-9a-f-]{30,}$/i.test(text)
    );
  });
  const fallback = String(getBuddyEmail(buddy) || "").trim();
  return name
    ? String(name)
    : fallback && !/^\d+$/.test(fallback)
      ? fallback
      : "Chat User";
};

const normalizeAssetUrl = (value: unknown): string => {
  const url = String(value || "").trim();

  if (!url) return "";
  if (/^(data:|blob:|https?:\/\/)/i.test(url)) return url;

  const apiUrl = import.meta.env.VITE_API_URL || "";
  if (apiUrl && url.startsWith("/")) {
    return `${apiUrl.replace(/\/$/, "")}${url}`;
  }

  return url;
};

export const getImageUrl = (item: ChatRecord | null | undefined): string => {
  if (!item) return "";

  // Prefer the User Management profile, then use compatible legacy fields when
  // the profile is empty. This keeps avatars visible while the profile API and
  // conversation payload are being refreshed at different times.
  const imageCandidates = relatedUserRecords(item).flatMap((record) => [
    record.profileImage,
    record.profile_image,
    record.imageUrl,
    record.profilePicture,
    record.picture,
    record.photo,
    record.image_url,
    record.photo_url,
    record.profile_image_url,
    record.thumbnail_url,
    record.icon_url,
    record.image,
  ]);

  for (const candidate of imageCandidates) {
    const imageUrl = normalizeAssetUrl(candidate);
    if (imageUrl) return imageUrl;
  }

  return "";
};

const pickStatusValue = (value: unknown): unknown => {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "boolean") return value ? "available" : "unavailable";

  if (typeof value === "object") {
    const record = value as ChatRecord;
    return (
      record.status ||
      record.state ||
      record.label ||
      record.text ||
      record.name ||
      record.availability ||
      record.presence ||
      record.value ||
      ""
    );
  }

  return "";
};

export const getAvailability = (item: ChatRecord | null | undefined): ChatAvailability => {
  const rawStatus =
    [
      item?.availability,
      item?.availability_status,
      item?.availabilityStatus,
      item?.presence,
      item?.presence_status,
      item?.presenceStatus,
      item?.status,
      item?.status_message,
      item?.statusMessage,
      item?.user_status,
      item?.userStatus,
      item?.connection_status,
      item?.connectionStatus,
      item?.chat_status,
      item?.chatStatus,
      item?.online_status,
      item?.onlineStatus,
      item?.state,
      item?.mode,
    ]
      .map(pickStatusValue)
      .find(Boolean) || "";
  const rawStatusText = String(rawStatus).toLowerCase();

  const booleanAvailability =
    item?.is_available ?? item?.isAvailable ?? item?.is_online ?? item?.isOnline ?? item?.online;

  if (booleanAvailability === true) {
    return { label: "Available", color: "#22c55e" };
  }
  if (booleanAvailability === false) {
    return { label: "Unavailable", color: "#9aa3af" };
  }

  const status = normalizePresence(rawStatus);
  if (status === "do_not_disturb") {
    return { label: "Do Not Disturb", color: "#dc2626" };
  }
  if (status === "busy") {
    return { label: "Busy", color: "#ef4444" };
  }
  if (status === "offline") {
    return { label: "Offline", color: "#9aa3af" };
  }
  if (status === "away") {
    return { label: "Away", color: "#f59e0b" };
  }
  if (
    rawStatusText.includes("online") ||
    rawStatusText.includes("available") ||
    rawStatusText.includes("free") ||
    rawStatusText === "active" ||
    rawStatusText === "1"
  ) {
    return { label: "Available", color: "#22c55e" };
  }
  if (rawStatusText.includes("unavailable")) {
    return { label: "Offline", color: "#9aa3af" };
  }
  if (rawStatusText.includes("idle") || rawStatusText.includes("break")) {
    return { label: "Away", color: "#f59e0b" };
  }

  return { label: "Offline", color: "#9aa3af" };
};

export const getPhoneNumber = (item: ChatRecord | null | undefined): string | number =>
  item?.phone ||
  item?.mobile ||
  item?.mobile_number ||
  item?.phone_number ||
  item?.contact_number ||
  "";

export const getChannelId = (channel: ChatRecord | null | undefined): ChatId =>
  channel?.id ||
  channel?.conversationId ||
  channel?.conversation_id ||
  channel?.chatId ||
  channel?.chat_id ||
  channel?.groupId ||
  channel?.group_id ||
  channel?.channelId ||
  channel?.channel_id ||
  channel?.unique_name ||
  channel?.uniqueName ||
  "";

export const getChannelName = (channel: ChatRecord | null | undefined): string | number =>
  channel?.title ||
  channel?.name ||
  channel?.display_name ||
  channel?.groupName ||
  channel?.group_name ||
  getChannelId(channel) ||
  "Group";

export const getUnreadCount = (item: ChatRecord | null | undefined): number => {
  const value = item?.unreadCount ?? item?.unread_count ?? 0;

  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? count : 0;
};

export const normalizeChatError = (error: unknown): string => {
  const record = error && typeof error === "object" ? (error as ChatRecord) : {};
  const details = record.response?.data?.details;
  const detailText = typeof details === "string" ? details : details ? JSON.stringify(details) : "";

  return (
    [record.response?.data?.message, detailText].filter(Boolean).join(": ") ||
    (error instanceof Error ? error.message : record.message) ||
    "Chat request failed."
  );
};

const resolveMessageText = (value: unknown, depth = 0): string => {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object" || depth > 2) return "";

  const record = value as ChatRecord;
  const candidates = [
    record.content?.text,
    record.content?.message,
    record.content?.file_name,
    record.text,
    record.message,
  ];

  for (const candidate of candidates) {
    const text = resolveMessageText(candidate, depth + 1);
    if (text) return text;
  }

  return "";
};

export const getMessageText = (message: ChatRecord | null | undefined): string =>
  resolveMessageText(message);

export const CHAT_URL_PATTERN = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi;

export const toChatHref = (url: string) =>
  url.toLowerCase().startsWith("www.") ? `https://${url}` : url;

export const getChatHost = (url: string) => {
  try {
    return new URL(toChatHref(url)).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export const getFileUrl = (file: ChatRecord | null | undefined): string =>
  file?.url ||
  file?.Url ||
  file?.URL ||
  file?.fileUrl ||
  file?.FileUrl ||
  file?.file_url ||
  file?.attachmentUrl ||
  file?.AttachmentUrl ||
  file?.attachment_url ||
  file?.path ||
  file?.Path ||
  file?.filePath ||
  file?.FilePath ||
  file?.downloadUrl ||
  file?.download_url ||
  file?.publicUrl ||
  file?.public_url ||
  "";

export const getMessageAttachments = (message: ChatRecord | null | undefined): ChatAttachment[] => {
  const metadata = message?.metadata || message?.Metadata || {};
  const content = message?.content || message?.Content || {};
  const candidates = [
    metadata.file,
    metadata.File,
    metadata.attachment,
    metadata.Attachment,
    message?.file,
    message?.File,
    message?.attachment,
    message?.Attachment,
    content.file,
    content.File,
    content.attachment,
    content.Attachment,
    ...(Array.isArray(message?.attachments) ? message.attachments : []),
    ...(Array.isArray(message?.Attachments) ? message.Attachments : []),
    ...(Array.isArray(metadata.files) ? metadata.files : []),
    ...(Array.isArray(metadata.Files) ? metadata.Files : []),
    ...(Array.isArray(metadata.attachments) ? metadata.attachments : []),
    ...(Array.isArray(metadata.Attachments) ? metadata.Attachments : []),
    ...(Array.isArray(content.files) ? content.files : []),
    ...(Array.isArray(content.Files) ? content.Files : []),
    ...(Array.isArray(content.attachments) ? content.attachments : []),
    ...(Array.isArray(content.Attachments) ? content.Attachments : []),
  ].filter(Boolean);

  if ((metadata.type === "file" || metadata.Type === "file") && candidates.length === 0) {
    candidates.push(metadata);
  }

  return candidates.map((file, index) => {
    const name =
      file.name ||
      file.Name ||
      file.fileName ||
      file.FileName ||
      file.file_name ||
      file.originalName ||
      file.OriginalName ||
      file.original_name ||
      content.file_name ||
      content.fileName ||
      content.FileName ||
      message?.file_name ||
      "Document";

    return {
      id: file.id || file.Id || file.key || file.Key || getFileUrl(file) || `${name}-${index}`,
      name,
      url: getFileUrl(file),
      downloadUrl:
        file.downloadUrl || file.DownloadUrl || file.download_url || file.DownloadURL || "",
      size:
        file.size ||
        file.Size ||
        file.contentLength ||
        file.ContentLength ||
        file.content_length ||
        metadata.contentLength ||
        metadata.ContentLength,
      contentType:
        file.contentType ||
        file.ContentType ||
        file.content_type ||
        file.mimeType ||
        file.MimeType ||
        file.mime_type ||
        metadata.contentType ||
        metadata.ContentType ||
        "",
    };
  });
};

export const downloadAttachment = (event: Event | null | undefined, file: ChatRecord): void => {
  event?.preventDefault?.();
  event?.stopPropagation?.();
  const url = file?.downloadUrl || file?.download_url || file?.url;
  if (!url) return;

  // Presigned S3 URLs are cross-origin. Native navigation avoids CORS failures
  // that occur when fetching the URL with JavaScript and creating a Blob URL.
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name || file.fileName || "attachment";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
};
export const getMessageSenderId = (message: ChatRecord | null | undefined): string => {
  const sender = message?.sender || message?.from || message?.user || {};

  if (typeof sender === "string" || typeof sender === "number") {
    return String(sender);
  }

  return String(
    message?.senderId ||
      message?.sender_id ||
      message?.senderIdentityId ||
      message?.sender_identity_id ||
      sender?.appUserId ||
      sender?.app_user_id ||
      sender?.userId ||
      sender?.id ||
      sender?.user_id ||
      sender?.chatIdentityId ||
      sender?.email_id ||
      sender?.mailid ||
      sender?.email ||
      "",
  );
};

export const getMessageTime = (message: ChatRecord | null | undefined): string =>
  message?.createdAt ||
  message?.created_at ||
  message?.sentAt ||
  message?.sent_at ||
  message?.time ||
  message?.created_time ||
  message?.sent_time ||
  message?.timestamp ||
  "";

export const parseChatDate = (value: string | number | Date | null | undefined): Date => {
  if (typeof value === "number" || value instanceof Date) {
    const numeric = typeof value === "number" && value < 1e12 ? value * 1000 : value;
    return new Date(numeric);
  }
  const raw = String(value || "").trim();
  // .NET/MySQL DateTime values can contain more than JavaScript's portable
  // three fractional-second digits (for example .877105). Trim the extra
  // precision before parsing so browsers that reject that format do not leave
  // messages with an unknown timestamp and preserve the API's DESC order.
  const normalizedPrecision = raw.replace(
    /(\.\d{3})\d+(?=(?:[zZ]|[+-]\d{2}:?\d{2})?$)/,
    "$1",
  );
  // API timestamps without an offset are UTC; make that explicit before parsing.
  const normalized =
    normalizedPrecision && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(normalizedPrecision)
      ? `${normalizedPrecision}Z`
      : normalizedPrecision;
  return new Date(normalized);
};

export const formatMessageTime = (value: string | number | Date): string => {
  const date = parseChatDate(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
};
export const getMessageDayKey = (value: string | number | Date): string => {
  const date = parseChatDate(value);
  if (Number.isNaN(date.getTime())) return "";

  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

export const formatMessageDateLabel = (value: string | number | Date): string => {
  const date = parseChatDate(value);
  if (Number.isNaN(date.getTime())) return "";

  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfMessageDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDifference = Math.round(
    (startOfToday.getTime() - startOfMessageDay.getTime()) / (24 * 60 * 60 * 1000),
  );

  if (dayDifference === 0) return "Today";
  if (dayDifference === 1) return "Yesterday";

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  }).format(date);
};

const IMAGE_FILE_EXTENSION_PATTERN = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
const GENERIC_PASTED_IMAGE_NAME_PATTERN = /^image\.(png|jpe?g|gif|webp|bmp|svg)$/i;

const isImageFile = (file: File): boolean =>
  file.type.startsWith("image/") || (!file.type && IMAGE_FILE_EXTENSION_PATTERN.test(file.name));

const normalizePastedImageFile = (file: File, index: number, timestamp: number): File => {
  const mimeType = file.type && file.type.startsWith("image/") ? file.type : "image/png";
  const rawExt = mimeType.split("/")[1]?.split(";")[0]?.toLowerCase() || "png";
  const ext = rawExt === "jpeg" ? "jpg" : rawExt.replace(/[^a-z0-9]/g, "") || "png";
  const trimmedName = file.name.trim();
  const isGenericName =
    !trimmedName ||
    trimmedName.toLowerCase() === "blob" ||
    GENERIC_PASTED_IMAGE_NAME_PATTERN.test(trimmedName);

  if (!isGenericName) {
    return file.type
      ? file
      : new File([file], trimmedName, {
          type: mimeType,
          lastModified: file.lastModified || timestamp,
        });
  }

  const suffix = index > 0 ? `-${index + 1}` : "";
  return new File([file], `pasted-image-${timestamp}${suffix}.${ext}`, {
    type: mimeType,
    lastModified: file.lastModified || timestamp,
  });
};

export const extractPastedImageFiles = (clipboardData: DataTransfer | null | undefined): File[] => {
  if (!clipboardData) return [];

  const itemFiles: File[] = [];
  const items = Array.from(clipboardData.items || []);
  for (const item of items) {
    if (item.kind !== "file") continue;
    const file = item.getAsFile();
    if (file) itemFiles.push(file);
  }

  const candidateFiles = itemFiles.length > 0 ? itemFiles : Array.from(clipboardData.files || []);
  const imageFiles = candidateFiles.filter(isImageFile);
  if (!imageFiles.length) return [];

  const plainText = clipboardData.getData("text/plain").trim();
  if (plainText.length > 0) {
    const html = clipboardData.getData("text/html");
    const isImageUrlCopy = /^https?:\/\/\S+$/i.test(plainText) && /<img\b/i.test(html);
    if (!isImageUrlCopy) {
      return [];
    }
  }

  const timestamp = Date.now();
  return imageFiles.map((file, index) => normalizePastedImageFile(file, index, timestamp));
};
// End of chat helper exports.
