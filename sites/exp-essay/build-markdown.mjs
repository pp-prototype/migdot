import { readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { rolldown } from "rolldown";

const root = dirname(fileURLToPath(import.meta.url));
const output = join(root,"dist");
const bundle = await rolldown({ input: join(root,"markdown-source.mjs") });
const { output: chunks } = await bundle.write({
  file: join(output,"markdown.js"), format: "iife", minify: true
});
await bundle.close();

const packages = new Set();
for (const chunk of chunks) {
  if (chunk.type !== "chunk") continue;
  for (const id of Object.keys(chunk.modules)) {
    const match = id.match(/^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//);
    if (match) packages.add(match[1]);
  }
}
const notices = await Promise.all([...packages].sort().map(async path => {
  const { name, version } = JSON.parse(await readFile(join(path,"package.json"),"utf8"));
  const license = (await readdir(path)).find(file => /^licen[sc]e(?:\.|$)/i.test(file));
  if (!license) throw new Error("Missing license for "+name);
  return name+" "+version+"\n"+await readFile(join(path,license),"utf8");
}));
await writeFile(join(output,"markdown-licenses.txt"),notices.join("\n\n"));
