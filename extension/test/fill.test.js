const { test } = require("node:test");
const assert = require("node:assert");
const { JSDOM } = require("jsdom");
const { jobwatchFill } = require("../src/fill.js");

const PROFILE = {
  name: "Asha Rao", first_name: "Asha", last_name: "Rao", email: "asha@example.com", phone: "+91 90000 00000",
  linkedin: "https://linkedin.com/in/asha", github: "https://github.com/asha", website: "https://asha.dev",
  education: [{ school: "IIT Madras", degree: "B.Sc in Data Science" }],
};

test("fills empty fields by label, autocomplete and name, and leaves the rest", () => {
  const dom = new JSDOM(`<form>
    <label for="f">First name</label><input id="f">
    <label>Last Name <input name="lname"></label>
    <input type="email" autocomplete="email">
    <input placeholder="Mobile number">
    <input aria-label="LinkedIn profile URL">
    <input name="github_url">
    <label for="co">Company name</label><input id="co">
    <label for="u">University</label><input id="u">
    <input name="already" placeholder="Email again" value="kept@example.com">
    <input type="password" name="password">
    <input type="hidden" name="phone_hidden">
    <textarea aria-label="Cover letter"></textarea>
  </form>`);
  const doc = dom.window.document;
  const events = [];
  doc.querySelector("#f").addEventListener("input", () => events.push("input"));
  const { filled } = jobwatchFill(doc, PROFILE);
  const value = (sel) => doc.querySelector(sel).value;
  assert.equal(value("#f"), "Asha");
  assert.equal(value('[name="lname"]'), "Rao");
  assert.equal(value('[type="email"]'), "asha@example.com");
  assert.equal(value('[placeholder="Mobile number"]'), "+91 90000 00000");
  assert.equal(value('[aria-label="LinkedIn profile URL"]'), "https://linkedin.com/in/asha");
  assert.equal(value('[name="github_url"]'), "https://github.com/asha");
  assert.equal(value("#u"), "IIT Madras");
  assert.equal(value("#co"), "", "company is not the candidate's name");
  assert.equal(value('[name="already"]'), "kept@example.com", "never overwrites");
  assert.equal(value('[name="password"]'), "");
  assert.equal(value("textarea"), "");
  assert.deepEqual(events, ["input"]);
  assert.equal(filled.length, 7);
});

test("a single full name field gets the full name", () => {
  const dom = new JSDOM(`<label for="n">Full name</label><input id="n">`);
  jobwatchFill(dom.window.document, PROFILE);
  assert.equal(dom.window.document.querySelector("#n").value, "Asha Rao");
});
