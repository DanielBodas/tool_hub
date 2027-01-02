import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const unitPattern = /\.test\.(?:[cm]?js|[cm]?ts)$/;
const browserChecks = {
  shell: "scripts/check-route-motion.mjs",
  "space-3d": "scripts/check-space3d.mjs",
  "couple-balance": "tests/browser/couple-balance.fixture.mjs",
  "job-offer-evaluator": "tests/browser/job-opportunities.fixture.mjs",
};

function walk(directory) {
  return readdirSync(join(root, directory), { withFileTypes: true })
    .flatMap(entry => {
      const file = directory + "/" + entry.name;
      return entry.isDirectory() ? walk(file) : entry.isFile() && unitPattern.test(file) ? [file] : [];
    });
}
export function unitFiles() {
  return ["src", "tests", "scripts"].flatMap(walk).sort();
}
const modules = readdirSync(join(root, "src/modules"), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(root, "src/modules", entry.name, "metadata.ts")))
  .map(entry => entry.name);
// Test filenames predate some module IDs.
const prefixes = modules.flatMap(id => (id === "job-offer-evaluator" ? ["job-offer", "job-offers", "job-opportunities"] : [id]).map(prefix => [id, prefix]))
  .sort((a, b) => b[1].length - a[1].length);
export function moduleFor(file) {
  const match = file.match(/^src\/(?:modules|app\/(?:api|tools))\/([^/]+)\//);
  if (match && modules.includes(match[1])) return match[1];
  const nested = file.match(/^(?:tests\/(?:browser\/)?|scripts\/)([^/]+)\//);
  if (nested && modules.includes(nested[1])) return nested[1];
  const test = file.match(/^tests\/(?:browser\/)?([^/]+)$/);
  if (test) return prefixes.find(([, prefix]) => test[1].startsWith(prefix + ".") || test[1].startsWith(prefix + "-"))?.[0] ?? null;
  if (/^scripts\/(?:check-space3d|space3d-test)/.test(file)) return "space-3d";
  return null;
}
export function selectUnitTests(files, changed) {
  if (changed === null) return files; // unavailable comparison, never guess
  const scopes = new Set(changed.map(moduleFor));
  if (scopes.has(null)) return files; // shared or unclassified project file
  // A known module with no unit tests must not trigger tests of other tools.
  return files.filter(path => scopes.has(moduleFor(path)));
}
function git(args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trimEnd();
}
function changedFiles(base) {
  try {
    const ancestor = git(["merge-base", "HEAD", base]);
    if (!ancestor) throw new Error("No common ancestor");
    const tracked = git(["diff", "--no-renames", "--name-only", "-z", ancestor, "--"]);
    const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"]);
    return [...new Set([tracked, untracked].flatMap(value => value.split("\0")).filter(Boolean))];
  } catch {
    console.warn(`No se pudo comparar con ${base}. Se ejecutará toda la suite unitaria.`);
    return null;
  }
}
function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
// Most model tests run on Node alone. Only install on CI if a failed import
// names a real declared npm dependency, then repeat the exact same selection.
export function missingDeclaredDependency(output, declared) {
  const pattern = /Cannot find (?:package|module) ['"]([^'"]+)['"]/g;
  return [...output.matchAll(pattern)].some(([, specifier]) => {
    if (specifier.startsWith(".") || specifier.startsWith("/") || specifier.startsWith("node:")) return false;
    const name = specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
    return declared.has(name);
  });
}
function runUnit(files, installIfNeeded) {
  const args = ["--test", ...files];
  if (!installIfNeeded || existsSync(join(root, "node_modules"))) return run(args);
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  if (result.status === 0) return;
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const declared = new Set(Object.keys({...manifest.dependencies, ...manifest.devDependencies, ...manifest.optionalDependencies}));
  if (!missingDeclaredDependency((result.stdout ?? "") + (result.stderr ?? ""), declared)) process.exit(result.status ?? 1);
  console.log("La selección necesita una dependencia npm declarada. Instalando y repitiendo solo estos tests.");
  const install = spawnSync("npm", ["ci", "--prefer-offline", "--no-audit", "--no-fund"], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  if (install.error) throw install.error;
  if (install.status !== 0) process.exit(install.status ?? 1);
  run(args);
}
function main() {
  const [mode = "all", ...flags] = process.argv.slice(2);
  const option = (name, fallback) => {
    const index = flags.indexOf(name);
    if (index >= 0 && !flags[index + 1]) throw new Error(`Falta el valor de ${name}`);
    return index >= 0 ? flags[index + 1] : fallback;
  };
  if (mode === "browser") {
    const scope = option("--scope", "all");
    if (scope !== "all" && !Object.hasOwn(browserChecks, scope)) throw new Error("Navegador: módulo desconocido: " + scope);
    const entries = scope === "all" ? Object.values(browserChecks) : [browserChecks[scope]];
    for (const script of entries) {
      console.log("\nBrowser:", script);
      run([script]);
    }
    return;
  }
  if (!["all", "changed", "quick"].includes(mode)) throw new Error("Modo desconocido: " + mode);
  if (mode === "quick") {
    run(["node_modules/next/dist/bin/next", "typegen"]);
    // Reusa tsbuildinfo en sucesivas iteraciones; no realiza un build.
    run(["node_modules/typescript/bin/tsc", "--noEmit"]);
  }
  const all = unitFiles();
  if (!all.length) throw new Error("No se encontraron pruebas unitarias en el repositorio");
  const changed = mode === "all" ? null : changedFiles(option("--base", "origin/main"));
  const files = selectUnitTests(all, changed);
  if (changed !== null) {
    const scopes = new Set(changed.map(moduleFor));
    if (scopes.has(null)) console.log("Ámbito: código común o sin clasificar. Suite completa.");
    else {
      console.log("Módulos afectados:", [...scopes].sort().join(", ") || "ninguno");
      for (const scope of scopes) {
        if (!files.some(path => moduleFor(path) === scope)) {
          console.warn(`Sin unitarios propios para ${scope}. No se ejecutarán tests ajenos. Valida la funcionalidad en Preview y añade cobertura cuando proceda.`);
        }
      }
    }
  }
  console.log(`Pruebas unitarias: ${files.length}/${all.length} archivos (${mode})\n${files.join("\n")}`);
  if (files.length) runUnit(files, flags.includes("--install-if-needed"));
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
