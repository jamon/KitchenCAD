import { checkedDesign, type Design } from "./library.ts";

export type SharedLayout = { name: string; design: Design };
export const sharePrefix = "#layout=";
const maxLength = 65536;
export function shareFragment({ name, design }: SharedLayout) {
  const data = JSON.stringify([
    1,
    name,
    design.code,
    design.seed,
    design.pairs.map((p) => [p.number, p.input, p.output]),
  ]);
  const bytes = new TextEncoder().encode(data);
  if (bytes.length > (maxLength * 3) / 4)
    throw Error(
      "This layout is too large for a link. Use Export layout instead.",
    );
  const encoded = btoa(
    Array.from(bytes, (b) => String.fromCharCode(b)).join(""),
  )
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return sharePrefix + encoded;
}
export function shareUrl(base: string, fragment: string) {
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw Error("Enter the web address of a hosted KitchenCAD editor.");
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error("Use an HTTP or HTTPS KitchenCAD address without credentials.");
  url.search = "";
  url.hash = fragment;
  return url.href;
}
export function readShare(text: string): SharedLayout {
  const fragment = text.slice(text.indexOf("#"));
  const encoded = fragment.slice(sharePrefix.length);
  if (
    !fragment.startsWith(sharePrefix) ||
    encoded.length > maxLength ||
    !/^[\w-]+$/.test(encoded)
  )
    throw Error(
      "Invalid KitchenCAD link. Copy the complete link, including #layout=.",
    );
  try {
    const bytes = Uint8Array.from(
      atob(encoded.replaceAll("-", "+").replaceAll("_", "/")),
      (c) => c.charCodeAt(0),
    );
    const [version, name, code, seed, ports] = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    );
    if (
      version !== 1 ||
      typeof name !== "string" ||
      !name.trim() ||
      !Array.isArray(ports)
    )
      throw Error();
    const pairs = ports.map(
      ([number, input, output]: [number, string, string]) => ({
        number,
        input,
        output,
      }),
    );
    return { name: name.trim(), design: checkedDesign({ code, seed, pairs }) };
  } catch {
    throw Error(
      "This KitchenCAD link is incomplete or unsupported. Ask for a new link or a layout backup.",
    );
  }
}
