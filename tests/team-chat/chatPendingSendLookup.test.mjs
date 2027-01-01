import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(
  new URL("../../src/pages/team-chat/chatPendingSendLookup.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const moduleUrl = "data:text/javascript;base64," + Buffer.from(outputText).toString("base64");
const { requestPendingChatSendsForConversation } = await import(moduleUrl);

test("loads only the target conversation's pending sends and de-duplicates indexed matches", async () => {
  const calls = [];
  const localOnly = { clientMessageId: "local-only", localChatKey: "chat-1" };
  const sharedLocal = { clientMessageId: "shared", localChatKey: "chat-1" };
  const serverOnly = { clientMessageId: "server-only", chatId: "chat-1" };
  const sharedServer = { clientMessageId: "shared", chatId: "chat-1" };

  const resultsByIndex = {
    byLocalChatKey: [localOnly, sharedLocal],
    byChatId: [serverOnly, sharedServer],
  };
  const pendingStore = {
    index(name) {
      return {
        getAll(key) {
          calls.push({ name, key });
          const request = {
            result: resultsByIndex[name],
            error: null,
            onsuccess: null,
            onerror: null,
          };
          queueMicrotask(() => request.onsuccess?.());
          return request;
        },
      };
    },
  };

  const pendingSends = await new Promise((resolve, reject) => {
    requestPendingChatSendsForConversation(
      pendingStore,
      "chat-1",
      resolve,
      reject,
    );
  });

  assert.deepEqual(calls, [
    { name: "byLocalChatKey", key: "chat-1" },
    { name: "byChatId", key: "chat-1" },
  ]);
  assert.deepEqual(
    pendingSends.map((pending) => pending.clientMessageId),
    ["local-only", "shared", "server-only"],
  );
});