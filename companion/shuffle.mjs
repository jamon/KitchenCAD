import { readFileSync } from "node:fs";
import { calibrate } from "../src/shuffle.ts";
import { decode, encode } from "../src/layout.ts";

const [generation, restaurant, mode, ...args] = process.argv.slice(2);
const read = (path) => readFileSync(path, "utf8").trim();
try {
  if (!generation || !restaurant)
    throw Error(
      'Usage: node --experimental-strip-types companion/shuffle.mjs generation.json restaurant.json [predict code.txt | solve "x,y>x,y" ...]',
    );
  const c = calibrate(
    JSON.parse(read(generation)),
    JSON.parse(read(restaurant)),
  );
  let map = c.base;
  if (mode === "predict" && args.length === 1) map = decode(read(args[0]));
  else if (mode === "solve")
    map = c.solve(
      args.map((arg) => {
        if (!/^\d+,\d+>\d+,\d+$/.test(arg))
          throw Error("Expected inputX,inputY>outputX,outputY");
        return arg.split(">");
      }),
    );
  else if (mode)
    throw Error(
      "Expected predict with a code file or solve with one argument per link.",
    );
  console.error(`${mode ? "Predicted" : "Observed"} · fixed seed ${c.seed}`);
  for (const [a, b] of c.predict(map)) console.error(`IN (${a}) → OUT (${b})`);
  if (mode === "solve") console.log(encode(map));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
