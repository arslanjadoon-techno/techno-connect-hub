const test = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const { resolve } = require("node:path");
const Module = require("node:module");

const mod = new Module("chat-tests");
mod.paths = Module._nodeModulePaths(process.cwd());
const code = buildSync({
  stdin: {
    contents: [
      'export * from "./src/pages/team-chat/chatReceiptStatus";',
      'export * from "./src/pages/team-chat/chatMessageState";',
      'export * from "./src/pages/shell/notificationUtils";',
    ].join("\n"),
    resolveDir: process.cwd(),
  },
  platform: "node", bundle: true, format: "cjs", write: false,
  define: { "import.meta.env": "{}" },
}).outputFiles[0].text;
mod._compile(code, resolve("chat-tests.js"));
const { rememberReceiptStatus, handleMessageDelivered, handleMessagesRead, subscribeToReceipt,
  resolveReceiptStatus, mergeChatMessages, notificationKey } = mod.exports;

test("sender state only advances on explicit confirmation, delivery and read", () => {
  const tick = () => resolveReceiptStatus("m1", "client-1", "pending");
  assert.equal(tick(), "pending");
  rememberReceiptStatus(["client-1"], "sent");
  assert.equal(tick(), "sent");
  handleMessageDelivered({ chatId: "a", messageId: "m1", allDelivered: false });
  assert.equal(tick(), "sent");
  handleMessageDelivered({ chatId: "a", messageId: "m1", allDelivered: true });
  assert.equal(tick(), "delivered");
  handleMessagesRead({ chatId: "b", isDirect: true, readAt: Date.now(), messageIds: ["m2"] });
  handleMessagesRead({ chatId: "a", isDirect: true, readAt: Date.now(), messageIds: [] });
  assert.equal(tick(), "delivered");
  handleMessagesRead({ chatId: "a", status: "read", messageIds: ["m1"] });
  handleMessageDelivered({ chatId: "a", messageId: "m1" });
  rememberReceiptStatus(["m1"], "sent");
  rememberReceiptStatus(["client-1"], "failed");
  assert.equal(tick(), "read");
});

test("duplicate ACKs notify just the matching subscribers and unsubscribe cleanly", () => {
  let calls = 0;
  const off1 = subscribeToReceipt("multi", () => calls++);
  const off2 = subscribeToReceipt("multi", () => calls++);
  const off3 = subscribeToReceipt("other", () => assert.fail("unrelated update"));
  rememberReceiptStatus(["multi", "multi"], "delivered");
  assert.equal(calls, 2);
  off1();
  rememberReceiptStatus(["multi"], "seen");
  assert.equal(calls, 3);
  off2();
  off3();
});

test("late REST confirmation bridges a temporary id with a server copy", () => {
  const rows = mergeChatMessages([{id:"client-3",clientMessageId:"client-3",deliveryStatus:"pending"}],
    [{id:"m3", deliveryStatus:"read"}], [{id:"m3",clientMessageId:"client-3",deliveryStatus:"sent"}]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, "m3");
  assert.equal(rows[0].deliveryStatus, "read");
});
test("large histories deduplicate by server id", () => {
  const rows = Array.from({length: 10000}, (_, i) => ({id: String(i), createdAt: 1700000000000+i}));
  assert.equal(mergeChatMessages(rows, rows).length, 10000);
});
test("temporary and persistent notifications share only their message identity", () => {
  const row = { chatId:"a",messageId:"m",type:"chat_message",id:"temp" };
  assert.equal(notificationKey(row),notificationKey({...row,id:"persisted"}));
  assert.notEqual(notificationKey(row),notificationKey({...row,messageId:"other"}));
  for (const type of ["chat_reaction","otp_manager","otp:a"])
    assert.notEqual(notificationKey(row),notificationKey({...row,type,id:"persisted"}));
});
test("failed stays retryable and a late success wins", () => {
  rememberReceiptStatus(["client-4"],"failed");
  assert.equal(resolveReceiptStatus("", "client-4","pending"),"failed");
  rememberReceiptStatus(["client-4"],"sent");
  assert.equal(resolveReceiptStatus("", "client-4","failed"),"sent");
});
