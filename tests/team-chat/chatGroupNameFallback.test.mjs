import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const helperSource = await readFile(
  new URL("../../src/pages/team-chat/chatConversationPreview.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(helperSource, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const helperUrl = "data:text/javascript;base64," + Buffer.from(outputText).toString("base64");
const { getGroupPreviewTitle } = await import(helperUrl);
const realtimeUpdateSource = await readFile(
  new URL("../../src/pages/team-chat/useChatRealtimeMessageUpdate.ts", import.meta.url),
  "utf8",
);

test("prefers a group title from conversation data or the selected chat raw record", () => {
  assert.equal(getGroupPreviewTitle({ title: "Operations" }, { title: "Group" }), "Operations");
  assert.equal(
    getGroupPreviewTitle(undefined, { title: "Group", raw: { title: "Support" } }),
    "Support",
  );
});

test("omits the generic selected-chat fallback instead of storing it as a group title", () => {
  assert.equal(getGroupPreviewTitle(undefined, { title: "Group" }), undefined);
  assert.equal(getGroupPreviewTitle(undefined, { title: "group" }), undefined);
});

test("keeps a useful selected-chat title when no raw group title is available", () => {
  assert.equal(getGroupPreviewTitle(undefined, { title: "Engineering" }), "Engineering");
});

test("realtime preview stores a title only when a group title is known", () => {
  assert.match(
    realtimeUpdateSource,
    /getGroupPreviewTitle\(matchingConversation,\s*selectedChat\)/,
  );
  assert.match(
    realtimeUpdateSource,
    /\.\.\.\(previewTitle \? \{ title: String\(previewTitle\) \} : \{\}\)/,
  );
  assert.match(realtimeUpdateSource, /if \(!isDirectConversation && !previewTitle\) return null;/);
  assert.doesNotMatch(
    realtimeUpdateSource,
    /matchingConversation\?\.title \|\| selectedChat\?\.title \|\| "Group"/,
  );
});
