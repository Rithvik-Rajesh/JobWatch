import { call, loadSettings } from "./settings.js";

const $ = (id) => document.getElementById(id);
let captured = null;

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const say = (id, message, tone = "") => {
  $(id).className = `status ${tone}`;
  $(id).innerHTML = message;
};

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url || "")) throw new Error("Open a job page first.");
  return tab;
}

async function read() {
  try {
    const tab = await activeTab();
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["src/extract.js"] });
    captured = result;
    const p = result.preview;
    $("preview").innerHTML = `
      <h2>${escape(p.title || "Untitled job")}</h2>
      <span>${escape(p.company || "Company not found")}${p.location ? ` · ${escape(p.location)}` : ""}</span>
      <span class="tag">Read from ${escape(p.source)}</span>
      ${p.hasDescription ? "" : '<span class="warn">No description found. Select the job text on the page before saving to include it.</span>'}`;
    $("save").disabled = !p.title;
  } catch (e) {
    $("preview").innerHTML = `<span class="muted">${escape(e.message || e)}</span>`;
  }
}

$("save").addEventListener("click", async () => {
  $("save").disabled = true;
  say("saveStatus", "Saving…", "muted");
  try {
    const result = await call("/jobs/capture", { method: "POST", body: { ...captured.payload, initial_status: $("status").value } });
    const { server } = await loadSettings();
    const review = result.needs_review.length ? ` Check the ${result.needs_review.join(", ")} in JobWatch.` : "";
    say("saveStatus", `${result.created ? "Saved" : "Already saved"}: ${escape(result.title)} at ${escape(result.company_name)}.${escape(review)} <a href="${server}/" target="_blank">Open JobWatch</a>`, "ok");
  } catch (e) {
    say("saveStatus", escape(e.message || e), "bad");
    $("save").disabled = false;
  }
});

$("fill").addEventListener("click", async () => {
  say("fillStatus", "Filling…", "muted");
  try {
    const tab = await activeTab();
    const profile = await call("/extension/profile");
    const inject = async (target) => {
      await chrome.scripting.executeScript({ target, func: (p) => (window.__jobwatchProfile = p), args: [profile] });
      return chrome.scripting.executeScript({ target, files: ["src/fill.js"] });
    };
    // Embedded forms (Greenhouse, Lever) often live in frames from another site, which this click may not cover.
    const results = await inject({ tabId: tab.id, allFrames: true }).catch(() => inject({ tabId: tab.id }));
    const filled = results.flatMap((r) => r.result?.filled || []);
    say("fillStatus", filled.length ? `Filled ${filled.length} field${filled.length === 1 ? "" : "s"}: ${escape(filled.join(", "))}. Review everything before you submit.` : "No empty fields here matched your profile.", filled.length ? "ok" : "muted");
  } catch (e) {
    say("fillStatus", escape(e.message || e), "bad");
  }
});

read();
