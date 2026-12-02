import { basename, dirname, join } from "node:path";

const archive = Bun.argv[2];
const { id, version, homepage, requires } = await Bun.file(
  new URL("./manggo.plugin.json", import.meta.url),
).json();
const url = `${homepage}/releases/download/v${version}/${basename(archive)}`;
const sha256 = new Bun.CryptoHasher("sha256")
  .update(await Bun.file(archive).bytes())
  .digest("hex");
const feed = { id, versions: [{ version, url, sha256, requires }] };
await Bun.write(
  join(dirname(archive), "update.json"),
  JSON.stringify(feed, null, 2) + "\n",
);
