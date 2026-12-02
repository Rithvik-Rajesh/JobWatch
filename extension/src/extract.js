/**
 * Reads the job on the current page. Injected into the tab by the popup; the value of the last expression is
 * returned to it. Nothing is sent anywhere from here, and the page is never fetched again by JobWatch.
 *
 * Structured data (schema.org JobPosting) is used when the page has it. Otherwise a few site-specific readers
 * (LinkedIn, Naukri, Wellfound) and a generic reader build an equivalent JobPosting from the page text.
 */
function jobwatchExtract(doc, loc) {
  const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
  const first = (selectors) => {
    for (const s of selectors) {
      const el = doc.querySelector(s);
      if (el && text(el)) return el;
    }
    return null;
  };
  const block = (selectors) => {
    const el = first(selectors);
    return el ? (el.innerText || el.textContent || "").trim() : "";
  };

  const jsonLd = [];
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const value = JSON.parse(script.textContent);
      (Array.isArray(value) ? value : [value]).forEach((v) => v && typeof v === "object" && jsonLd.push(v));
    } catch {
      /* broken JSON-LD on the page: ignore it */
    }
  }
  const isJob = (o) => o && (o["@type"] === "JobPosting" || (Array.isArray(o["@type"]) && o["@type"].includes("JobPosting")));
  const findJob = (node) => {
    if (Array.isArray(node)) return node.map(findJob).find(Boolean) || null;
    if (!node || typeof node !== "object") return null;
    if (isJob(node)) return node;
    return findJob(node["@graph"] || node.mainEntity || null);
  };

  const meta = {};
  for (const m of doc.querySelectorAll("meta[property], meta[name]")) {
    const key = (m.getAttribute("property") || m.getAttribute("name") || "").toLowerCase();
    if (/^(og:|twitter:)?(title|description|site_name)$/.test(key) && m.content) meta[key] = m.content;
  }

  const host = loc.hostname.replace(/^www\./, "");
  const readers = {
    "linkedin.com": {
      title: [".job-details-jobs-unified-top-card__job-title h1", ".job-details-jobs-unified-top-card__job-title", ".top-card-layout__title", "h1"],
      company: [".job-details-jobs-unified-top-card__company-name a", ".job-details-jobs-unified-top-card__company-name", ".topcard__org-name-link", ".topcard__flavor"],
      location: [".job-details-jobs-unified-top-card__primary-description-container .tvm__text", ".job-details-jobs-unified-top-card__bullet", ".topcard__flavor--bullet"],
      description: ["#job-details", ".jobs-description__content", ".show-more-less-html__markup", ".description__text"],
    },
    "naukri.com": {
      title: ["h1"],
      company: ['[class*="jd-header-comp-name"] a', '[class*="jd-header-comp-name"]', ".jd-header-comp-name"],
      location: ['[class*="jhc__location"] a', '[class*="location"] a', '[class*="loc"] span'],
      description: ['[class*="dang-inner-html"]', '[class*="job-desc"]', ".job-desc"],
    },
    "wellfound.com": {
      title: ["h1"],
      company: ['a[href*="/company/"] h2', 'a[href*="/company/"]'],
      location: ['[class*="location"]'],
      description: ['[class*="description"]', "main"],
    },
  };
  const site = Object.keys(readers).find((h) => host === h || host.endsWith("." + h));
  // Anywhere else, try schema.org microdata, then every known site's selectors (job boards get embedded and
  // copied), then common class names.
  const all = (key) => Object.values(readers).flatMap((r) => r[key]).filter((s) => s !== "h1" && s !== "main");
  const reader = readers[site] || {
    title: ['[itemprop="title"]', ...all("title"), "h1"],
    company: ['[itemprop="hiringOrganization"]', ...all("company"), '[class*="company-name"]', '[class*="companyName"]'],
    location: ['[itemprop="jobLocation"]', ...all("location"), '[class*="location"]'],
    description: ['[itemprop="description"]', ...all("description"), '[class*="job-description"]', '[class*="jobDescription"]', "article"],
  };
  // The element holding the most paragraph and list text is usually the description.
  const densest = () => {
    const totals = new Map();
    for (const el of doc.querySelectorAll("p, li")) {
      const parent = el.parentElement;
      if (parent) totals.set(parent, (totals.get(parent) || 0) + text(el).length);
    }
    const [best] = [...totals.entries()].sort((a, b) => b[1] - a[1])[0] || [];
    return best ? (best.innerText || best.textContent || "").trim() : "";
  };

  let source = "structured data";
  let job = findJob(jsonLd);
  if (!job) {
    const found = block(reader.description);
    const description = (found.length > 200 ? found : densest()).slice(0, 30000);
    job = {
      "@type": "JobPosting",
      title: text(first(reader.title)) || meta["og:title"] || doc.title,
      hiringOrganization: { name: text(first(reader.company)) || meta["og:site_name"] || "" },
      description: description.length > 200 ? description : "",
    };
    const place = text(first(reader.location));
    if (place) job.jobLocation = [{ address: place }];
    jsonLd.push(job);
    source = site || "page text";
  }

  const org = job.hiringOrganization;
  const address = (job.jobLocation && [].concat(job.jobLocation)[0]?.address) || "";
  return {
    payload: {
      page_url: loc.href,
      page_title: doc.title,
      json_ld: jsonLd,
      selected_text: String((doc.defaultView && doc.defaultView.getSelection && doc.defaultView.getSelection()) || "").slice(0, 20000) || null,
      meta,
    },
    preview: {
      title: String(job.title || job.name || "").trim(),
      company: String((org && (org.name || org)) || "").trim(),
      location: typeof address === "string" ? address : [address.addressLocality, address.addressCountry].filter(Boolean).join(", "),
      hasDescription: Boolean(job.description),
      source,
    },
  };
}

typeof module !== "undefined" ? (module.exports = { jobwatchExtract }) : jobwatchExtract(document, location);
