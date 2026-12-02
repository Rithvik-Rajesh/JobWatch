const { test } = require("node:test");
const assert = require("node:assert");
const { JSDOM } = require("jsdom");
const { jobwatchExtract } = require("../src/extract.js");

const page = (html, url) => {
  const dom = new JSDOM(html, { url });
  return jobwatchExtract(dom.window.document, dom.window.location);
};

test("uses schema.org JobPosting when the page has it", () => {
  const ld = { "@context": "https://schema.org", "@graph": [{ "@type": "WebPage" }, { "@type": "JobPosting", title: "Backend Engineer", hiringOrganization: { name: "Acme" }, jobLocation: { address: { addressLocality: "Pune", addressCountry: "IN" } }, description: "Build APIs" }] };
  const r = page(`<title>Jobs</title><script type="application/ld+json">${JSON.stringify(ld)}</script>`, "https://careers.acme.com/jobs/1");
  assert.equal(r.preview.title, "Backend Engineer");
  assert.equal(r.preview.company, "Acme");
  assert.equal(r.preview.location, "Pune, IN");
  assert.equal(r.preview.source, "structured data");
  assert.equal(r.payload.json_ld.length, 1);
  assert.equal(r.payload.page_url, "https://careers.acme.com/jobs/1");
});

test("reads a LinkedIn job page without structured data", () => {
  const html = `<title>LinkedIn</title><meta property="og:site_name" content="LinkedIn">
    <div class="job-details-jobs-unified-top-card__job-title"><h1>Software Engineer, New Grad</h1></div>
    <div class="job-details-jobs-unified-top-card__company-name"><a>Stripe</a></div>
    <div class="job-details-jobs-unified-top-card__primary-description-container"><span class="tvm__text">Bengaluru, Karnataka, India</span></div>
    <div id="job-details">${"We are hiring engineers to build payment infrastructure. ".repeat(10)}</div>`;
  const r = page(html, "https://www.linkedin.com/jobs/view/123/");
  assert.deepEqual([r.preview.title, r.preview.company, r.preview.location, r.preview.source], ["Software Engineer, New Grad", "Stripe", "Bengaluru, Karnataka, India", "linkedin.com"]);
  const job = r.payload.json_ld.at(-1);
  assert.equal(job["@type"], "JobPosting");
  assert.ok(job.description.includes("payment infrastructure"));
});

test("falls back to the page heading and site name anywhere else", () => {
  const r = page(`<title>Careers</title><meta property="og:site_name" content="Tiny Startup"><h1>Data Analyst</h1><main>short</main>`, "https://tiny.example/jobs/9");
  assert.equal(r.preview.title, "Data Analyst");
  assert.equal(r.preview.company, "Tiny Startup");
  assert.equal(r.preview.hasDescription, false);
  assert.equal(r.preview.source, "page text");
});

test("ignores broken JSON-LD", () => {
  const r = page(`<script type="application/ld+json">{not json</script><h1>Role</h1>`, "https://x.example/");
  assert.equal(r.preview.title, "Role");
});

test("finds the description as the densest block of paragraphs", () => {
  const body = "<p>" + "We build payment APIs in Go for millions of users. ".repeat(3) + "</p>";
  const r = page(`<h1>Platform Engineer</h1><nav><li>Home</li></nav><section>${body.repeat(3)}<ul><li>Go</li><li>Kubernetes</li></ul></section>`, "https://jobs.example/9");
  assert.ok(r.preview.hasDescription);
  assert.ok(r.payload.json_ld.at(-1).description.includes("payment APIs"));
});
