import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(
  new URL("../../src/pages/team-chat/chatMessageOrder.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
const { compareChatMessageClientSequence } = await import(moduleUrl);

test("uses sender sequence to order accepted messages with tied server timestamps", () => {
  assert.equal(
    compareChatMessageClientSequence(
      { authorId: "sender", clientSequence: 12 },
      { authorId: "sender", clientSequence: 13 },
    ),
    -1,
  );
});

test("does not apply one sender's sequence to messages from another sender", () => {
  assert.equal(
    compareChatMessageClientSequence(
      { authorId: "sender-a", clientSequence: 12 },
      { authorId: "sender-b", clientSequence: 13 },
    ),
    null,
  );
});
