// Pure routing helpers. Runtime: Manggo moejs; no Node/Bun dependencies.
const field = (key, label, control, value, description, required = false) => ({
  key,
  label,
  control,
  default: value,
  description,
  required,
});
const text = (key, label, value = "", description = "", required = false) =>
  field(key, label, "text", value, description, required);
const bool = (key, label, value, description) =>
  field(key, label, "boolean", value, description);
const model = text("model", "模型 ID（可选）");
const auto = bool(
  "autoSend",
  "自动发送",
  false,
  "打开链接后可能立即发送并产生费用；默认关闭。",
);
const promptField = field(
  "promptTemplate",
  "提示词模板",
  "textarea",
  "{text}",
  "用 {text} 表示选中文字，可重复使用。",
  true,
);
const backupField = bool(
  "copyBackup",
  "同时复制提示词",
  false,
  "调用前覆盖系统剪贴板，便于手动粘贴。",
);
const provider = (id, name, type, route, fields = []) => ({
  id,
  name,
  type,
  route,
  fields: [promptField, backupField, ...fields],
});

export const providers = [
  provider(
    "claude-desktop",
    "Claude Desktop",
    "uri",
    "claude://claude.ai/new?q={prompt}",
  ),
  provider("chatwise", "ChatWise", "uri", "chatwise://chat?input={prompt}", [
    model,
    text("assistant", "助手 ID（可选）"),
    text("promptId", "ChatWise 预设提示词 ID（可选）"),
    field(
      "instruction",
      "系统提示词（可选）",
      "textarea",
      "",
      "传入 ChatWise 的 instruction 参数。",
    ),
  ]),
  provider("boltai", "BoltAI", "uri", "bolt://new-chat?message={prompt}", [
    auto,
  ]),
  provider("deepchat", "DeepChat", "uri", "deepchat://start?msg={prompt}", [
    model,
    field(
      "system",
      "系统提示词（可选）",
      "textarea",
      "",
      "传入 DeepChat 的 system 参数。",
    ),
  ]),
  provider("codex", "Codex", "uri", "codex://new?prompt={prompt}"),
  provider("custom-deeplink", "自定义 Deep Link", "uri", null, [
    text(
      "uriTemplate",
      "Deep Link 模板",
      "",
      "例如 chatwise://chat?input={prompt}；{prompt} 自动 URL 编码。",
      true,
    ),
  ]),
  provider("custom-program", "自定义程序路径＋参数", "program", null, [
    text(
      "applicationPath",
      "程序绝对路径",
      "",
      "Windows EXE / macOS .app / Linux 可执行程序。",
      true,
    ),
    field(
      "argumentsJson",
      "参数 JSON 数组",
      "textarea",
      '["{prompt}"]',
      "每个数组元素是一个参数；{prompt} 替换为原始提示词，不经 Shell。",
      true,
    ),
  ]),
];
export const MAX_URL_LENGTH = 16000; // conservative plugin limit, not a guarantee from the OS/browser
const prohibited =
  /^(?:file|data|javascript|vbscript|shell|about|blob|chrome|ms-msdt|ms-settings|mailto|tel|sms|powershell|cmd):/i;
const controlChars = /[\u0000-\u001f\u007f]/;
const replaceToken = (s, token, value) => s.split(token).join(value);
const configuredString = (v) => (typeof v === "string" ? v.trim() : "");
function defaults(provider, saved = {}) {
  const result = {};
  for (const f of provider.fields)
    result[f.key] = saved && saved[f.key] != null ? saved[f.key] : f.default;
  return result;
}
export function makePrompt(selectedText, template) {
  if (typeof selectedText !== "string" || !selectedText.trim())
    throw new Error("请先选中非空文本。");
  if (typeof template !== "string" || !template.includes("{text}"))
    throw new Error("提示词模板必须包含 {text}。");
  const value = replaceToken(template, "{text}", selectedText);
  if (value.includes("\u0000"))
    throw new Error("提示词包含不支持的 NUL 字符。");
  return value;
}
function encode(value) {
  try {
    return encodeURIComponent(value);
  } catch (_) {
    throw new Error("提示词或参数包含无效 Unicode 字符。");
  }
}
function uri(value) {
  if (
    typeof value !== "string" ||
    controlChars.test(value) ||
    /\s/.test(value) ||
    !/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ||
    prohibited.test(value) ||
    /^https?:/i.test(value) ||
    value.includes("\\")
  )
    throw new Error(
      "请输入有效的自定义应用协议（scheme://…），不要使用危险协议。",
    );
  return value;
}
function templateURL(template, encoded) {
  if (typeof template !== "string" || !template.includes("{prompt}"))
    throw new Error("调用模板必须包含 {prompt}。");
  const head = template.match(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i);
  if (!head || head[0].includes("{prompt}") || head[0].includes("@"))
    throw new Error(
      "协议和主机必须固定，{prompt} 只能位于路径、查询参数或片段中。",
    );
  return uri(replaceToken(template, "{prompt}", encoded));
}
function append(value, params) {
  for (const [key, val] of params) {
    if (typeof val === "string" && val.trim())
      value += (value.includes("?") ? "&" : "?") + key + "=" + encode(val);
  }
  return value;
}
function programPath(value, osType) {
  const path = configuredString(value);
  const win = /^[a-z]:[\\/]/i.test(path) || /^\\\\[^\\]+\\[^\\]+\\/.test(path);
  const posix = path.startsWith("/") && !path.startsWith("//");
  if (
    !path ||
    controlChars.test(path) ||
    path.includes('"') ||
    /\{(?:prompt|text)\}/.test(path) ||
    (osType === "Windows_NT"
      ? !win
      : osType === "Darwin" || osType === "Linux"
        ? !posix
        : !win && !posix)
  )
    throw new Error("请填写当前系统的程序绝对路径，不要包含命令或占位符。");
  const name = path.split(/[\\/]/).pop().toLowerCase();
  if (
    /^(?:cmd|powershell|pwsh|sh|bash|zsh|fish|dash|ksh|csh|tcsh|wscript|cscript|mshta)(?:\.exe)?$/.test(
      name,
    ) ||
    /\.(?:bat|cmd|ps1|vbs|js|sh)$/i.test(name)
  )
    throw new Error("请直接选择聊天应用，不要选择 Shell、脚本或命令解释器。");
  return path;
}
function programArgs(value, prompt) {
  let args;
  try {
    args = JSON.parse(value);
  } catch (_) {
    throw new Error(
      '参数必须是合法 JSON 字符串数组，例如 ["--prompt", "{prompt}"]。',
    );
  }
  if (
    !Array.isArray(args) ||
    !args.every((a) => typeof a === "string") ||
    !args.some((a) => a.includes("{prompt}"))
  )
    throw new Error("参数必须为字符串数组，且至少一个元素包含 {prompt}。");
  args = args.map((a) => replaceToken(a, "{prompt}", prompt));
  if (args.some((a) => a.includes("\u0000")))
    throw new Error("程序参数不能含 NUL 字符。");
  return args;
}
function checkURLLength(url) {
  if (url.length > MAX_URL_LENGTH)
    throw new Error("调用地址过长，请缩短选区或提示词。");
}

export function buildPlan(id, selectedText, saved, osType) {
  const p = providers.find((item) => item.id === id);
  if (!p) throw new Error("未知聊天目标。");
  const c = defaults(p, saved);
  const prompt = makePrompt(selectedText, c.promptTemplate);
  const copy = c.copyBackup === true;
  if (p.type === "program")
    return {
      type: p.type,
      path: programPath(c.applicationPath, osType),
      args: programArgs(c.argumentsJson, prompt),
      prompt,
      copy,
    };
  const route = p.route ?? configuredString(c.uriTemplate);
  let url = templateURL(route, encode(prompt));
  if (id === "chatwise")
    url = append(url, [
      ["model", c.model],
      ["assistant", c.assistant],
      ["prompt", c.promptId],
      ["instruction", c.instruction],
    ]);
  if (id === "deepchat")
    url = append(url, [
      ["model", c.model],
      ["system", c.system],
    ]);
  if (c.autoSend === true && id === "boltai") url += "&autosend=true";
  checkURLLength(url);
  return { type: p.type, url, prompt, copy };
}
