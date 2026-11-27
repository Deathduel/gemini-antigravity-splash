import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(__dirname, "ui", "app.js");
const tplPath = path.join(__dirname, "ui", "template.html");
const distDir = path.join(__dirname, "ui", "dist");
const outHtml = path.join(distDir, "panel.html");

fs.mkdirSync(distDir, { recursive: true });

const result = await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  format: "esm",
  minify: true,
  write: false,
  target: "es2022",
});

const bundledJs = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const template = fs.readFileSync(tplPath, "utf8");
const finalHtml = template.replace(
  "<!-- INLINE_SCRIPT -->",
  () => `<script type="module">\n${bundledJs}\n</script>`
);

fs.writeFileSync(outHtml, finalHtml, "utf8");
console.log(`Built single-file MCP App UI: ${outHtml} (${finalHtml.length} bytes)`);
