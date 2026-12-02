import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { zipSync, unzipSync } from "fflate";
import "./build-manifest.mjs";

const root = import.meta.dir;
const dist = join(root, "dist");
const runtimeFiles = [
  "manggo.plugin.json",
  "main.js",
  "providers.js",
  "icon.png",
  "README.md",
];
const sourceFiles = [
  "build-manifest.mjs",
  "build-update.mjs",
  ".github/workflows/release.yml",
  "package.json",
  "package.mjs",
  "bun.lock",
  "bunfig.toml",
  ".gitignore",
];

function runBun(...args) {
  const result = Bun.spawnSync([process.execPath, ...args], {
    cwd: root,
    stdout: "inherit",
    stderr: "inherit",
  });
  if (!result.success) throw new Error(`构建失败：bun ${args.join(" ")}`);
}

async function readFiles(names) {
  const entries = await Promise.all(
    names.map(async (name) => [name, await Bun.file(join(root, name)).bytes()]),
  );
  return Object.fromEntries(entries);
}

async function writeZip(path, files) {
  // A fixed local ZIP timestamp keeps the release checksum reproducible.
  const bytes = zipSync(files, { mtime: new Date(2000, 0, 1) });
  await Bun.write(path, bytes);
  const extracted = unzipSync(await Bun.file(path).bytes());
  if (!Bun.deepEquals(extracted, files))
    throw new Error(`压缩包校验失败：${path}`);
}

await mkdir(dist, { recursive: true });
const stage = await mkdtemp(join(dist, ".build-"));
try {
  const plugin = "manggo-plugin-ai-chat.mplugin";
  const source = "manggo-plugin-ai-chat-source.zip";
  const runtime = await readFiles(runtimeFiles);
  await writeZip(join(stage, plugin), runtime);
  runBun("build-update.mjs", join(stage, plugin));
  const update = await Bun.file(join(stage, "update.json")).bytes();
  await writeZip(join(stage, source), {
    ...runtime,
    ...(await readFiles(sourceFiles)),
    "update.json": update,
  });
  for (const name of [plugin, source, "update.json"]) {
    await rename(join(stage, name), join(dist, name));
  }
  await Bun.write(join(root, "update.json"), update);
} finally {
  await rm(stage, { recursive: true, force: true });
}
