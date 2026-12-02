/**
 * Fills empty fields of an application form from your JobWatch profile. Injected by the popup after it stores
 * the profile in `window.__jobwatchProfile`. It never submits anything, overwrites only empty fields, and marks
 * what it filled so you can review it.
 */
function jobwatchFill(doc, profile) {
  const win = doc.defaultView;
  const edu = (profile.education || [])[0] || {};
  // Order matters: the first rule that matches a field wins.
  const rules = [
    { key: "first_name", value: profile.first_name, auto: ["given-name"], re: /first[\s_-]*name|given[\s_-]*name|\bfname\b/ },
    { key: "last_name", value: profile.last_name, auto: ["family-name"], re: /last[\s_-]*name|surname|family[\s_-]*name|\blname\b/ },
    { key: "email", value: profile.email, auto: ["email"], re: /e-?mail/ },
    { key: "phone", value: profile.phone, auto: ["tel", "tel-national"], re: /phone|mobile|contact[\s_-]*number|\btel\b/ },
    { key: "linkedin", value: profile.linkedin, auto: [], re: /linked[\s_-]*in/ },
    { key: "github", value: profile.github, auto: [], re: /github/ },
    { key: "website", value: profile.website, auto: ["url"], re: /website|portfolio|personal[\s_-]*(site|page|url)|blog/ },
    { key: "school", value: edu.school, auto: [], re: /school|university|college|institut/ },
    { key: "degree", value: edu.degree, auto: [], re: /degree|qualification|discipline|major/ },
    { key: "name", value: profile.name, auto: ["name"], re: /full[\s_-]*name|your[\s_-]*name|^name\b|candidate[\s_-]*name|legal[\s_-]*name/ },
  ];

  const labelFor = (el) => {
    const parts = [];
    if (el.id) {
      const label = doc.querySelector(`label[for="${win.CSS ? win.CSS.escape(el.id) : el.id}"]`);
      if (label) parts.push(label.textContent);
    }
    const wrapping = el.closest("label");
    if (wrapping) parts.push(wrapping.textContent);
    for (const id of (el.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean)) {
      const ref = doc.getElementById(id);
      if (ref) parts.push(ref.textContent);
    }
    parts.push(el.getAttribute("aria-label") || "", el.getAttribute("placeholder") || "", el.name || "", el.id || "");
    return parts.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
  };

  const setValue = (el, value) => {
    // React and similar frameworks watch the native setter, so set it there and announce the change.
    const proto = el instanceof win.HTMLTextAreaElement ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    setter ? setter.call(el, value) : (el.value = value);
    el.dispatchEvent(new win.Event("input", { bubbles: true }));
    el.dispatchEvent(new win.Event("change", { bubbles: true }));
  };

  const filled = [];
  const used = new Set();
  const fields = doc.querySelectorAll('input:not([type]), input[type="text"], input[type="email"], input[type="tel"], input[type="url"], textarea');
  for (const el of fields) {
    const style = win.getComputedStyle(el);
    if (el.disabled || el.readOnly || el.value.trim() || el.hidden || style.display === "none" || style.visibility === "hidden") continue;
    const label = labelFor(el);
    const auto = (el.getAttribute("autocomplete") || "").toLowerCase();
    const rule = rules.find((r) => r.value && !used.has(r.key) && (r.auto.includes(auto) || (r.re.test(label) && !(r.key === "name" && /company|employer|school|first|last|user/.test(label)))));
    if (!rule) continue;
    setValue(el, rule.value);
    el.style.outline = "2px solid #6d5dfc";
    el.style.outlineOffset = "2px";
    used.add(rule.key);
    filled.push(rule.key.replace("_", " "));
  }
  return { filled };
}

typeof module !== "undefined" ? (module.exports = { jobwatchFill }) : jobwatchFill(document, window.__jobwatchProfile || {});
