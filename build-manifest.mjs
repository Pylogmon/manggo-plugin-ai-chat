import { providers } from "./providers.js";
const { name, version } = await Bun.file(
  new URL("./package.json", import.meta.url),
).json();
const author = "Pylogmon";
const homepage = `https://github.com/${author}/${name}`;
const entry = (id) =>
  "open" +
  id
    .split("-")
    .map((s) => s[0].toUpperCase() + s.slice(1))
    .join("");
const manifest = {
  manifestVersion: 1,
  id: "com.pylogmon.manggo.ai-chat",
  name: "AI 聊天助手",
  version,
  description: "通过应用链接或程序参数，将选中文字带到 AI 桌面客户端。",
  author,
  homepage,
  updateUrl: `${homepage}/releases/latest/download/update.json`,
  icon: "icon.png",
  requires: {
    capabilities: ["desktop.openURI", "desktop.launch"],
    platforms: ["darwin", "windows", "linux"],
  },
  runtime: { kind: "moejs", api: "manggo.plugin.v1", main: "main.js" },
  services: providers.map((p) => ({
    id: p.id,
    kind: "action",
    displayName: p.name,
    iconName: "chat_bubble",
    entry: entry(p.id),
    precheck: "hasText",
    enabledByDefault: false,
    permissions: [p.type === "program" ? "desktop.launch" : "desktop.openURI"],
    config: p.fields,
  })),
};
await Bun.write(
  new URL("./manggo.plugin.json", import.meta.url),
  JSON.stringify(manifest, null, 2) + "\n",
);
