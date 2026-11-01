// Shared import-boundary checker. Keep this file identical in every repository.
import { readdir, readFile } from "node:fs/promises"
import { join, sep } from "node:path"

async function sourceFiles(root, directory) {
  const entries = await readdir(join(root, directory), { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await sourceFiles(root, path))
    else if (/\.(c|m)?tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")) files.push(path.split(sep).join("/"))
  }
  return files
}

const IMPORT = /(?:^|[\s;])(?:import|export)\s+(type\s+)?(?:([\s\S]*?)\s+from\s+)?["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)/g

function importsOf(text) {
  const found = []
  for (const match of text.matchAll(IMPORT)) {
    const specifier = match[3] ?? match[4]
    const clause = match[2] ?? ""
    const names = [...clause.matchAll(/\{([\s\S]*?)\}/g)]
      .flatMap((group) => group[1].split(","))
      .map((name) => name.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0].trim())
      .filter(Boolean)
    found.push({ specifier, names })
  }
  return found
}

function violationsFor(rule, file, imports) {
  const hits = []
  for (const { specifier, names } of imports) {
    if (rule.forbidSpecifiers?.some((pattern) => pattern.test(specifier))) hits.push(`imports '${specifier}'`)
    for (const symbolRule of rule.forbidSymbols ?? []) {
      if (!symbolRule.from.test(specifier)) continue
      for (const name of names) if (symbolRule.names.includes(name)) hits.push(`imports '${name}' from '${specifier}'`)
    }
  }
  return hits
}

/** `root` is the repository directory; every rule directory is relative to it. */
export async function checkBoundaries(root, rules) {
  const failures = []
  for (const rule of rules) {
    const files = (await sourceFiles(root, rule.directory)).filter((file) => !(rule.exclude ?? []).some((prefix) => file.startsWith(prefix)))
    const allowed = new Set(rule.allow ?? [])
    const stillViolating = new Set()
    for (const file of files) {
      const hits = violationsFor(rule, file, importsOf(await readFile(join(root, file), "utf8")))
      if (hits.length === 0) continue
      if (allowed.has(file)) { stillViolating.add(file); continue }
      for (const hit of hits) failures.push(`${file}: ${hit} — ${rule.reason}`)
    }
    for (const file of allowed) {
      if (!stillViolating.has(file)) failures.push(`${file}: allowlisted for "${rule.name}" but no longer violates; remove it from the allowlist`)
    }
  }
  if (failures.length > 0) {
    console.error(`Import boundary check failed:\n  ${failures.join("\n  ")}`)
    process.exitCode = 1
    return
  }
  console.log(`Import boundaries OK (${rules.length} rule${rules.length === 1 ? "" : "s"}).`)
}
