import { call, DEFAULT_SERVER, loadSettings } from "./settings.js";

const $ = (id) => document.getElementById(id);
const say = (text, tone) => {
  $("status").textContent = text;
  $("status").className = `status ${tone}`;
};

const { server, token } = await loadSettings();
$("server").value = server || DEFAULT_SERVER;
$("token").value = token;

async function save() {
  const value = ($("server").value.trim() || DEFAULT_SERVER).replace(/\/+$/, "");
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(value)) {
    say("Use your local JobWatch address, such as http://localhost:8077.", "bad");
    return false;
  }
  await chrome.storage.local.set({ server: value, token: $("token").value.trim() });
  return true;
}

$("save").addEventListener("click", async () => (await save()) && say("Saved.", "ok"));
$("test").addEventListener("click", async () => {
  if (!(await save())) return;
  try {
    await call("/extension/ping");
    say("Connected to JobWatch.", "ok");
  } catch (e) {
    say(e.message, "bad");
  }
});
