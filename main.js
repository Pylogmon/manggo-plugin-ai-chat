import { buildPlan } from "./providers.js";

// A precheck never invokes the host, and does not check installation state.
export function hasText(selectedText) {
  return typeof selectedText === "string" && selectedText.trim().length > 0;
}
export function execute(id, selectedText, options = {}) {
  const { config, manggo, utils } = options;
  const plan = buildPlan(id, selectedText, config, utils && utils.osType);
  if (!manggo) throw new Error("Manggo 桌面宿主不可用。");
  const method = plan.type === "program" ? "launchApplication" : "openURI";
  if (
    typeof manggo[method] !== "function" ||
    (plan.copy && typeof manggo.copyToClipboard !== "function")
  )
    throw new Error("当前 Manggo 缺少所需桌面操作，请更新应用。");
  // All input validation occurs before any host operation. No result is returned by host methods.
  if (plan.copy) manggo.copyToClipboard(plan.prompt);
  if (plan.type === "program") manggo.launchApplication(plan.path, plan.args);
  else manggo[method](plan.url);
}
export function openClaudeDesktop(text, options) {
  return execute("claude-desktop", text, options);
}
export function openChatwise(text, options) {
  return execute("chatwise", text, options);
}
export function openBoltai(text, options) {
  return execute("boltai", text, options);
}
export function openDeepchat(text, options) {
  return execute("deepchat", text, options);
}
export function openCodex(text, options) {
  return execute("codex", text, options);
}
export function openCustomDeeplink(text, options) {
  return execute("custom-deeplink", text, options);
}
export function openCustomProgram(text, options) {
  return execute("custom-program", text, options);
}
