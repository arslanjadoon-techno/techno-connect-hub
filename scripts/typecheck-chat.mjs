import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configPath = path.join(projectRoot, "tsconfig.json");
const configFile = ts.readConfigFile(configPath, ts.sys.readFile);

if (configFile.error) {
  console.error(
    ts.formatDiagnosticsWithColorAndContext([configFile.error], {
      getCurrentDirectory: () => projectRoot,
      getCanonicalFileName: (file) => file,
      getNewLine: () => "\n",
    }),
  );
  process.exit(1);
}

const parsed = ts.parseJsonConfigFileContent(
  configFile.config,
  ts.sys,
  projectRoot,
  undefined,
  configPath,
);
const roots = parsed.fileNames.filter((file) => {
  const relativePath = path.relative(projectRoot, file).replaceAll("\\", "/");
  return (
    relativePath.startsWith("src/pages/team-chat/") ||
    relativePath.startsWith("src/services/Team-chat/") ||
    relativePath === "src/pages/shell/DirectCallProvider.tsx" ||
    relativePath === "src/pages/shell/GroupCallProvider.tsx"
  );
});

if (roots.length === 0) {
  console.error("No Team Chat TypeScript files were found in tsconfig.json.");
  process.exit(1);
}

const program = ts.createProgram({ rootNames: roots, options: parsed.options });
const allDiagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
const inScopeDiagnostics = allDiagnostics.filter((diagnostic) => {
  if (!diagnostic.file) return true;
  const relativePath = path.relative(projectRoot, diagnostic.file.fileName).replaceAll("\\", "/");
  return (
    relativePath.startsWith("src/pages/team-chat/") ||
    relativePath.startsWith("src/services/Team-chat/") ||
    relativePath === "src/pages/shell/DirectCallProvider.tsx" ||
    relativePath === "src/pages/shell/GroupCallProvider.tsx"
  );
});
const outOfScopeDiagnostics = allDiagnostics.filter(
  (diagnostic) => !inScopeDiagnostics.includes(diagnostic),
);

if (inScopeDiagnostics.length > 0) {
  console.error(
    ts.formatDiagnosticsWithColorAndContext(inScopeDiagnostics, {
      getCurrentDirectory: () => projectRoot,
      getCanonicalFileName: (file) => file,
      getNewLine: () => "\n",
    }),
  );
  process.exit(1);
}

console.log(`Team Chat type-check passed (${roots.length} root files).`);
if (outOfScopeDiagnostics.length > 0) {
  const countsByFile = new Map();
  outOfScopeDiagnostics.forEach((diagnostic) => {
    const file = diagnostic.file
      ? path.relative(projectRoot, diagnostic.file.fileName).replaceAll("\\", "/")
      : "<config>";
    countsByFile.set(file, (countsByFile.get(file) || 0) + 1);
  });
  const summary = [...countsByFile.entries()]
    .map(([file, count]) => `${file} (${count})`)
    .join(", ");
  console.log(
    `Existing diagnostics outside chat scope were excluded: ${summary}. Run npm run typecheck for the repository-wide check.`,
  );
}
