import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const helperSource = await readFile(
  new URL("../../src/pages/team-chat/chatPinning.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(helperSource, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const helperUrl = "data:text/javascript;base64," + Buffer.from(outputText).toString("base64");
const { countPinnedGroups } = await import(helperUrl);
const conversationListSource = await readFile(
  new URL("../../src/pages/team-chat/sidebar/ConversationList.tsx", import.meta.url),
  "utf8",
);
const chatSidebarSource = await readFile(
  new URL("../../src/pages/team-chat/ChatSidebar.tsx", import.meta.url),
  "utf8",
);
const chatSystemViewSource = await readFile(
  new URL("../../src/pages/team-chat/ChatSystemView.tsx", import.meta.url),
  "utf8",
);

test("counts pinned groups from the full conversation list even when the sidebar is filtered", () => {
  const allConversations = Array.from({ length: 6 }, (_, index) => ({
    id: "group-" + index,
    __conversationType: "group",
  }));
  const pinnedKeys = new Set([
    "group:group-0",
    "group:group-1",
    "group:group-2",
    "group:group-3",
    "group:group-4",
  ]);
  const getKey = (conversation) => "group:" + conversation.id;
  const isPinned = (_conversation, key) => pinnedKeys.has(key);

  assert.equal(countPinnedGroups(allConversations, getKey, isPinned), 5);
  assert.equal(
    countPinnedGroups(allConversations.filter((item) => item.id === "group-5"), getKey, isPinned),
    0,
  );
});

test("counts each pinned group once and ignores pinned direct chats", () => {
  const conversations = [
    { id: "group-1", __conversationType: "group" },
    { id: "group-1", __conversationType: "group" },
    { id: "direct-1", __conversationType: "person" },
  ];
  const pinnedKeys = new Set(["group:group-1", "person:direct-1"]);
  const getKey = (conversation) => conversation.__conversationType + ":" + conversation.id;

  assert.equal(
    countPinnedGroups(conversations, getKey, (_conversation, key) => pinnedKeys.has(key)),
    1,
  );
});

test("uses the unfiltered conversation list for pin-limit checks and refreshes after pin failures", () => {
  assert.match(
    conversationListSource,
    /countPinnedGroups\(\s*allConversationItems,\s*getConversationKey,\s*isPinnedFor\s*\)/,
  );
  assert.match(chatSidebarSource, /allConversationItems=\{allConversationItems\}/);
  assert.match(chatSystemViewSource, /allConversationItems=\{conversationItems\}/);

  const togglePinnedBlock = conversationListSource.match(
    /const togglePinned = useCallback\([\s\S]*?\n  \);\s*\n\s*const \{ visibleItems/,
  )?.[0];
  assert.ok(togglePinnedBlock, "Expected the pin toggle callback to be present");
  assert.match(togglePinnedBlock, /catch \(error\) \{[\s\S]*?onRefresh\?\.\(\);/);
});
