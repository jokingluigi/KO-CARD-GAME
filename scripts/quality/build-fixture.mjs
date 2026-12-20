/** 검사 서버도 컴파일해 실행한다. 변환기/스키마 생성기 메모리는 서버 RSS에 섞지 않는다. */
import { createRequire, isBuiltin } from "node:module";
import { readFile } from "node:fs/promises";
import { resolve, dirname, extname } from "node:path";
import { pathToFileURL } from "node:url";
const require = createRequire(
  new URL("../../artifacts/api-server/package.json", import.meta.url),
);
const { build } = require("esbuild");
await build({
  entryPoints: ["lib/db/qa/shop-decks.test.ts"],
  outfile: ".local/quality/fixture.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  loader: { ".sql": "text" },
  plugins: [
    {
      name: "quality-server-dependencies",
      setup(api) {
        api.onResolve({ filter: /^[^./]/ }, (args) => {
          if (args.path.startsWith("@workspace/")) return;
          return {
            path: isBuiltin(args.path)
              ? args.path
              : import.meta.resolve(
                  args.path,
                  pathToFileURL(args.importer).href,
                ),
            external: true,
          };
        });
        api.onLoad({ filter: /\.tsx?$/ }, async (args) => {
          const contents = (await readFile(args.path, "utf8"))
            .replace(
              /import\.meta\.url\b/g,
              JSON.stringify(pathToFileURL(args.path).href),
            )
            .replace(
              /import\.meta\.dirname\b/g,
              JSON.stringify(dirname(args.path)),
            )
            .replace(/import\.meta\.filename\b/g, JSON.stringify(args.path));
          return {
            contents,
            loader: extname(args.path) === ".tsx" ? "tsx" : "ts",
            resolveDir: dirname(args.path),
          };
        });
      },
    },
  ],
});
