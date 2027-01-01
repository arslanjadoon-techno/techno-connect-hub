import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(
  new URL("../../src/services/Team-chat/chat.service.ts", import.meta.url),
  "utf8",
);
const sourceFile = ts.createSourceFile(
  "chat.service.ts",
  source,
  ts.ScriptTarget.Latest,
  true,
);
const interfaces = new Map(
  sourceFile.statements
    .filter(ts.isInterfaceDeclaration)
    .map((declaration) => [declaration.name.text, declaration]),
);

function propertyNames(interfaceName) {
  const declaration = interfaces.get(interfaceName);
  assert.ok(declaration, "Missing " + interfaceName);
  return declaration.members
    .filter(ts.isPropertySignature)
    .map((member) => member.name.getText(sourceFile))
    .sort();
}

function responseTypeFor(serviceName) {
  const declaration = sourceFile.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => statement.declarationList.declarations)
    .find((item) => ts.isIdentifier(item.name) && item.name.text === serviceName);
  assert.ok(declaration, "Missing " + serviceName);

  let responseType;
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "get"
    ) {
      responseType = node.typeArguments?.[0]?.getText(sourceFile);
    }
    ts.forEachChild(node, visit);
  }
  visit(declaration.initializer);
  return responseType;
}

test("conversation-list services match their endpoint response contracts", () => {
  assert.deepEqual(
    propertyNames("ChatConversationsResponse"),
    ["data", "pagination", "success"],
  );
  assert.deepEqual(
    propertyNames("ChatPinnedConversationsResponse"),
    ["data", "success"],
  );
  assert.equal(responseTypeFor("getChatConversationsService"), "ChatConversationsResponse");
  assert.equal(responseTypeFor("getPinnedChatConversationsService"), "ChatPinnedConversationsResponse");
});