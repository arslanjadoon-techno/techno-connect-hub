import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(
  new URL("../../src/pages/team-chat/chatSearchPagination.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
const { mergeChatSearchItems, readChatSearchPage } = await import(moduleUrl);

test("reads paginated users from the backend directory response", () => {
  const page = readChatSearchPage({
    success: true,
    data: {
      data: [{ id: 51, fullName: "A Person" }],
      pagination: { page: 2, pageSize: 50, hasMore: true },
    },
  });

  assert.deepEqual(page, {
    items: [{ id: 51, fullName: "A Person" }],
    hasMore: true,
    nextCursor: null,
  });
});

test("reads cursor pagination from backend message search", () => {
  const page = readChatSearchPage({
    success: true,
    data: {
      data: [{ id: "message-51", text: "match" }],
      pagination: { limit: 25, hasMore: true, nextCursor: "older-page" },
    },
  });

  assert.equal(page.items[0].id, "message-51");
  assert.equal(page.hasMore, true);
  assert.equal(page.nextCursor, "older-page");
});

test("merges later search pages without duplicating records", () => {
  const merged = mergeChatSearchItems(
    [
      { id: "a", name: "First version" },
      { id: "b", name: "Second" },
    ],
    [
      { id: "b", name: "Duplicate" },
      { id: "c", name: "Third" },
    ],
    (item) => item.id,
  );

  assert.deepEqual(merged, [
    { id: "a", name: "First version" },
    { id: "b", name: "Second" },
    { id: "c", name: "Third" },
  ]);
});
