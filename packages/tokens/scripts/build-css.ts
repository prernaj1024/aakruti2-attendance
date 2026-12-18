/**
 * Generates the Tailwind v4 theme (`packages/ui/src/theme.css`) from the tokens,
 * so CSS never drifts from `src/index.ts`. Run: pnpm --filter @aakruti/tokens build:css
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { semantic, typography, radius, shadow, breakpoints, motion } from "../src/index.ts";

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const lines: string[] = [];
const add = (name: string, value: string | number) => lines.push(`  --${name}: ${value};`);

// Drop Tailwind's default palette so only design-system colours can be used.
add("color-*", "initial");
add("color-white", "#FFFFFF");
add("color-black", "#000000");

for (const [key, value] of Object.entries(semantic)) {
  if (typeof value === "string") add(`color-${kebab(key)}`, value);
}
for (const [tone, pair] of Object.entries(semantic.status)) {
  add(`color-status-${tone}`, pair.fg);
  add(`color-status-${tone}-bg`, pair.bg);
  add(`color-status-${tone}-solid`, pair.solid);
}

for (const [kind, pair] of Object.entries(semantic.day)) {
  add(`color-day-${kebab(kind)}`, pair.bg);
  add(`color-day-${kebab(kind)}-fg`, pair.fg);
}

add("font-en", `var(--font-plus-jakarta), "${typography.fontFamily.en}", system-ui, sans-serif`);
add("font-hi", `var(--font-noto-devanagari), "${typography.fontFamily.hi}", system-ui, sans-serif`);
add("font-sans", "var(--font-en)");

for (const [key, [size, lh]] of Object.entries(typography.size)) {
  add(`text-${key}`, `${size / 16}rem`);
  add(`text-${key}--line-height`, `${lh / 16}rem`);
}
for (const [key, value] of Object.entries(radius)) add(`radius-${key}`, `${value}px`);
for (const [key, value] of Object.entries(shadow)) add(`shadow-${key}`, value);
for (const [key, value] of Object.entries(breakpoints)) add(`breakpoint-${key}`, `${value / 16}rem`);
add("ease-standard", motion.easing.standard);

const css = `/* GENERATED from packages/tokens — do not edit by hand. Run: pnpm --filter @aakruti/tokens build:css */
@theme {
${lines.join("\n")}
}
`;

const out = fileURLToPath(new URL("../../ui/src/theme.css", import.meta.url));
writeFileSync(out, css);
console.log(`Wrote ${lines.length} tokens to ${out}`);
