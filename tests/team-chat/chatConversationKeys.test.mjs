import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const sourceUrl = new URL("../../src/pages/team-chat/chatConversationKeys.ts", import.meta.url);
const source = await readFile(sourceUrl, "utf8");
const helperSource = await readFile(
  new URL("../../src/pages/team-chat/chatHealper.ts", import.meta.url),
  "utf8",
);
const { outputText: helperOutput } = ts.transpileModule(helperSource, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const helperUrl = `data:text/javascript;base64,${Buffer.from(helperOutput).toString("base64")}`;
const { parseChatDate } = await import(helperUrl);
globalThis.__chatTestParseDate = parseChatDate;
const sourceWithDateParser = source.replace(
  /^import \{ parseChatDate \} from "\.\/chatHealper";\r?\n/m,
  "const parseChatDate = globalThis.__chatTestParseDate;\n",
);

assert.notEqual(sourceWithDateParser, source, "Expected the chat date helper import to be present");

const { outputText } = ts.transpileModule(sourceWithDateParser, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
const { dedupeConversationRecords, getConversationActivityTime, updateConversationPreview } =
  await import(moduleUrl);
delete globalThis.__chatTestParseDate;

test("merges a partial newer conversation without pairing old text with its timestamp", () => {
  const previous = {
    id: "conversation-a",
    type: "group",
    lastMessage: { id: "message-10", createdAt: "2026-12-31T10:00:00.000Z" },
    lastMessageAt: "2026-12-31T10:00:00.000Z",
    unreadCount: 2,
  };
  const partialNewer = {
    id: "conversation-a",
    type: "group",
    lastMessageAt: "2026-12-31T12:00:00.000Z",
    title: "Updated title",
  };

  const [merged] = dedupeConversationRecords([previous, partialNewer]);

  assert.equal(merged.title, "Updated title");
  assert.equal(merged.lastMessage.id, "message-10");
  assert.equal(merged.lastMessageAt, "2026-12-31T10:00:00.000Z");
  assert.equal(merged.last_message, merged.lastMessage);
  assert.equal(merged.last_message_at, merged.lastMessageAt);
  assert.equal(getConversationActivityTime(merged), Date.parse("2026-12-31T10:00:00.000Z"));
});

test("honors an explicit null latest message instead of restoring stale text", () => {
  const [merged] = dedupeConversationRecords([
    {
      id: "conversation-a",
      type: "group",
      lastMessage: { id: "message-10", createdAt: "2026-12-31T10:00:00.000Z" },
      lastMessageAt: "2026-12-31T10:00:00.000Z",
    },
    {
      id: "conversation-a",
      type: "group",
      lastMessage: null,
      lastMessageAt: "2026-12-31T12:00:00.000Z",
    },
  ]);

  assert.equal(merged.lastMessage, null);
  assert.equal(merged.last_message, null);
  assert.equal(merged.lastMessageAt, "2026-12-31T12:00:00.000Z");
  assert.equal(getConversationActivityTime(merged), Date.parse("2026-12-31T12:00:00.000Z"));
});

test("uses the later backend preview timestamp when message and conversation timestamps differ", () => {
  const conversation = {
    id: "conversation-a",
    type: "group",
    lastMessage: { id: "message-11", createdAt: "2026-12-31T11:00:00.000Z" },
    lastMessageAt: "2026-12-31T12:00:00.000Z",
  };

  assert.equal(getConversationActivityTime(conversation), Date.parse("2026-12-31T12:00:00.000Z"));
  const [merged] = dedupeConversationRecords([
    {
      id: "conversation-a",
      type: "group",
      lastMessage: { id: "message-10", createdAt: "2026-12-31T10:00:00.000Z" },
      lastMessageAt: "2026-12-31T10:00:00.000Z",
    },
    conversation,
  ]);
  assert.equal(merged.lastMessage.id, "message-11");
  assert.equal(merged.lastMessageAt, "2026-12-31T12:00:00.000Z");
});

test("keeps a newer preview and ordering while incrementing unread for a stale message once", () => {
  const other = {
    id: "conversation-b",
    type: "group",
    lastMessage: { id: "message-other", createdAt: "2026-12-31T11:00:00.000Z" },
    lastMessageAt: "2026-12-31T11:00:00.000Z",
  };
  const target = {
    id: "conversation-a",
    type: "group",
    lastMessage: { id: "message-new", createdAt: "2026-12-31T10:00:00.000Z" },
    lastMessageAt: "2026-12-31T10:00:00.000Z",
    unreadCount: 0,
  };
  const staleMessage = { id: "message-old", createdAt: "2026-12-31T09:00:00.000Z" };

  const stale = updateConversationPreview([other, target], {
    chatId: "conversation-a",
    message: staleMessage,
    unreadIncrement: 1,
  });
  assert.deepEqual(
    stale.map((conversation) => conversation.id),
    ["conversation-b", "conversation-a"],
  );
  assert.equal(stale[1].lastMessage.id, "message-new");
  assert.equal(stale[1].lastMessageAt, "2026-12-31T10:00:00.000Z");
  assert.equal(stale[1].unreadCount, 1);

  const duplicate = updateConversationPreview(stale, {
    chatId: "conversation-a",
    message: staleMessage,
    unreadIncrement: 0,
  });
  assert.equal(duplicate[1].unreadCount, 1);
  assert.equal(duplicate[1].lastMessage.id, "message-new");
});
