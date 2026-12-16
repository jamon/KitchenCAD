import { execFileSync } from "node:child_process";
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";
import { viteSingleFile } from "vite-plugin-singlefile";

function revision() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 8);
  try {
    const git = (...args: string[]) =>
      execFileSync("git", args, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    return (
      git("rev-parse", "--short=8", "HEAD") +
      (git("status", "--porcelain") ? "-modified" : "")
    );
  } catch {
    return "local"; // A source archive need not have Git metadata.
  }
}

export default defineConfig({
  plugins: [solid(), viteSingleFile()],
  build: { license: true },
  define: {
    "import.meta.env.KITCHENCAD_BUILD": JSON.stringify(
      `${process.env.npm_package_version} · ${revision()}`,
    ),
  },
});
