import { viteSingleFile } from "vite-plugin-singlefile";
import { readFileSync, writeFileSync } from "node:fs";
// Run the inlined bundle after the markup even in file viewers without module loading.
export default {
  build: { target: "es2019", rollupOptions: { output: { format: "iife" } } },
  plugins: [
    viteSingleFile(),
    {
      name: "classic-inline",
      apply: "build",
      enforce: "post",
      closeBundle() {
        const file = "dist/index.html";
        let script = "";
        const html = readFileSync(file, "utf8").replace(
          /<script type="module"[^>]*>([\s\S]*?)<\/script>/,
          (_, js) => {
            script = js;
            return "";
          },
        );
        if (!script) throw Error("Missing inline script");
        writeFileSync(
          file,
          html.replace(
            "</body>",
            () => "<script>" + script + "</script></body>",
          ),
        );
      },
    },
  ],
};
