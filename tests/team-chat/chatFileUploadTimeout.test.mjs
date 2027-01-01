import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const helperSource = await readFile(
  new URL("../../src/services/Team-chat/chatUploadTimeout.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(helperSource, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const helperUrl = "data:text/javascript;base64," + Buffer.from(outputText).toString("base64");
const {
  DEFAULT_CHAT_FILE_UPLOAD_TIMEOUT_MS,
  MAX_CHAT_FILE_UPLOAD_TIMEOUT_MS,
  MIN_CHAT_FILE_UPLOAD_TIMEOUT_MS,
  resolveChatFileUploadTimeoutMs,
} = await import(helperUrl);
const serviceSource = await readFile(
  new URL("../../src/services/Team-chat/chat.service.ts", import.meta.url),
  "utf8",
);

test("uses a finite five-minute default upload deadline", () => {
  assert.equal(DEFAULT_CHAT_FILE_UPLOAD_TIMEOUT_MS, 300_000);
  assert.equal(resolveChatFileUploadTimeoutMs(), 300_000);
});

test("accepts a configured upload deadline within the supported range", () => {
  assert.equal(resolveChatFileUploadTimeoutMs(90_000), 90_000);
});

test("clamps upload deadlines to the supported minimum and maximum", () => {
  assert.equal(resolveChatFileUploadTimeoutMs(1), MIN_CHAT_FILE_UPLOAD_TIMEOUT_MS);
  assert.equal(resolveChatFileUploadTimeoutMs(Number.MAX_SAFE_INTEGER), MAX_CHAT_FILE_UPLOAD_TIMEOUT_MS);
});

test("falls back to the default for invalid deadlines", () => {
  assert.equal(resolveChatFileUploadTimeoutMs(0), DEFAULT_CHAT_FILE_UPLOAD_TIMEOUT_MS);
  assert.equal(resolveChatFileUploadTimeoutMs(Number.NaN), DEFAULT_CHAT_FILE_UPLOAD_TIMEOUT_MS);
  assert.equal(resolveChatFileUploadTimeoutMs(Number.POSITIVE_INFINITY), DEFAULT_CHAT_FILE_UPLOAD_TIMEOUT_MS);
});

test("XHR applies the deadline and settles timeout and abort through the guarded finish path", () => {
  assert.match(serviceSource, /xhr\.timeout\s*=\s*timeoutMs;/);
  assert.match(
    serviceSource,
    /xhr\.ontimeout\s*=\s*\(\)\s*=>\s*finish\(\(\)\s*=>\s*reject\(createUploadTimeoutError\(\)\)\);/,
  );
  assert.match(serviceSource, /if\s*\(settled\)\s*return;/);
  assert.match(serviceSource, /if\s*\(!settled\)\s*xhr\.abort\(\);/);
});