import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { decode } from "../src/layout.ts";
import { bounds } from "../src/belt.ts";

const position = (s) => `${s.x},${s.z}`;
const roleKey = (sites) =>
  sites
    .map((s) => `${position(s)}:${s.role}`)
    .sort()
    .join(";");
const pairKey = (pairs) =>
  pairs
    .map((p) => `${position(p.input)}>${position(p.output)}`)
    .sort()
    .join(";");
const fingerprint = (text) =>
  createHash("sha256").update(text).digest("hex").slice(0, 12);

// Don't associate a restaurant with the last map in HQ simply because it was
// generated most recently: a player can start a different map or resume a run.
export function summarize(records) {
  const generations = new Map(),
    repeats = new Map(),
    lines = [];
  for (const report of records
    .slice()
    .sort((a, b) => a.utc.localeCompare(b.utc))) {
    const { session, stage, data, utc, gameModule } = report;
    if (
      report.schema !== 1 ||
      !Array.isArray(data?.sites) ||
      !["generation", "restaurant"].includes(stage)
    )
      throw Error(`Unsupported report ${report.id}`);
    const roles = roleKey(data.sites),
      key = JSON.stringify([session, gameModule, data.seedInt, roles]);
    const heading = `${utc} ${stage} · seed ${data.seed ?? "unknown"} · ${data.sites.length} sites`;
    if (stage === "generation") {
      lines.push(
        `${heading} · design ${data.designerText ? fingerprint(data.designerText) : "unknown"}`,
      );
      if (data.seedInt != null && roles) {
        const designs = generations.get(key) ?? new Set();
        designs.add(data.designerText);
        generations.set(key, designs);
      }
      continue;
    }
    const designs = generations.get(key);
    const code = designs?.size === 1 ? [...designs][0] : null;
    let b;
    if (code) {
      try {
        b = bounds(decode(code));
      } catch {
        /* non-editor code: display native coordinates */
      }
    }
    const coords = (s) =>
      b
        ? `(${s.x + Math.ceil((b.left + b.right) / 2)}, ${s.z + Math.ceil((b.bottom + b.top) / 2)})`
        : `(${s.x}, ${s.z})`;
    lines.push(
      `${heading} · ${data.pairs.length} links · ${code ? "matching HQ design " + fingerprint(code) : "no unique HQ match"} · ${b ? "editor x,y" : "game x,z"}`,
    );
    for (const { input, output } of data.pairs)
      lines.push(`  IN ${coords(input)} → OUT ${coords(output)}`);
    for (const s of data.unmatched)
      lines.push(`  Unmatched ${s.role} ${coords(s)}`);
    for (const e of data.errors) lines.push(`  Capture error: ${e}`);
    if (
      !code ||
      data.errors.length ||
      data.unmatched.length ||
      !data.pairs.length ||
      data.pairs.length * 2 !== data.sites.length
    )
      continue;
    const group = JSON.stringify([gameModule, data.seedInt, code]);
    const previous = repeats.get(group);
    const links = pairKey(data.pairs);
    if (previous)
      lines.push(
        `  Compared with ${previous.utc}: ${previous.roles === roles ? "same roles" : "DIFFERENT roles"}, ${previous.links === links ? "same links" : "DIFFERENT links"}.`,
      );
    else repeats.set(group, { utc, roles, links });
  }
  return lines;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const folder =
    process.argv[2] ??
    join(
      homedir(),
      "AppData",
      "LocalLow",
      "It's Happening",
      "PlateUp",
      "HutDiagnostics",
    );
  try {
    const files = readdirSync(folder).filter((name) => name.endsWith(".json"));
    if (!files.length)
      throw Error(
        "No reports yet. Generate a North Pole design in Kitchen Designer.",
      );
    const records = files.map((name) => {
      try {
        return JSON.parse(readFileSync(join(folder, name), "utf8"));
      } catch (err) {
        throw Error(`${name}: ${err.message}`);
      }
    });
    console.log(summarize(records).join("\n"));
  } catch (err) {
    console.error(`${folder}: ${err.message}`);
    process.exitCode = 1;
  }
}
