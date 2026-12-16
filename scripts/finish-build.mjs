import {
  readFileSync,
  writeFileSync,
  unlinkSync,
  rmdirSync,
  readdirSync,
} from "node:fs";
import assert from "node:assert/strict";

// Vite generates notices from the modules included in this particular bundle.
// Keep them inside the file that people download, not in a second asset.
const read = (path) => readFileSync(path, "utf8");
const page = "dist/index.html";
const notices = "dist/.vite/license.md";
const html = read(page);
const dependencies = read(notices);
assert.match(dependencies, /solid-js/);
assert.match(dependencies, /@kobalte\/core/);
assert.match(html, /<link [^>]*rel="icon"[^>]+href="data:image\/svg\+xml/);
assert.doesNotMatch(
  html,
  /<(?:script|img)\b[^>]*\ssrc="(?!data:)|<link\b[^>]*rel="stylesheet"/i,
);
assert.ok(
  html.includes(process.env.npm_package_version + " · "),
  "Missing KitchenCAD build identifier",
);
const text = (read("LICENSE") + "\n" + dependencies)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;");
assert.ok(html.includes("</body>"));
writeFileSync(
  page,
  html.replace(
    "</body>",
    () => `<pre hidden id="licenses">${text}</pre>\n</body>`,
  ),
);
unlinkSync(notices);
rmdirSync("dist/.vite");
assert.deepEqual(readdirSync("dist"), ["index.html"]);
console.log(
  `Standalone KitchenCAD ${process.env.npm_package_version}: ${readFileSync(page).length} bytes including license notices`,
);
