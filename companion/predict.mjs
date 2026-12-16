import { readFileSync } from "node:fs";
import { decode } from "../src/layout.ts";
import { predictSeed } from "../src/seed.ts";

try {
  const [, , file, seed] = process.argv;
  if (!file || !seed)
    throw Error(
      "Usage: node --experimental-strip-types companion/predict.mjs code.txt seed",
    );
  const m = decode(readFileSync(file, "utf8").trim());
  const p = predictSeed(m, seed);
  console.log(`${file} · ${m.w}×${m.h} · ${seed} · first-attempt prediction`);
  console.log(
    `Draws before huts: ${p.tables} dining + ${p.kitchen} kitchen + ${p.exterior} exterior = ${p.draws}`,
  );
  console.log("Predicted links in generation order (editor x,y):");
  for (const { input, output } of p.links)
    console.log(`IN (${input}) → OUT (${output})`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
