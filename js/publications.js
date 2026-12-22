/*
 * Publication list: BibTeX entries → HTML.
 * Shared by the browser (window.Publications) and the build step (scripts/build.js),
 * so the pre-rendered page and the live page are identical.
 */
(function (root, factory) {
  const BibTeX = typeof module === "object" && module.exports ? require("./bibtex.js") : root.BibTeX;
  const api = factory(BibTeX);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Publications = api;
})(typeof window !== "undefined" ? window : globalThis, function (BibTeX) {
  "use strict";

  const TYPE_LABELS = {
    journal: "Journal",
    conference: "Conference",
    workshop: "Workshop",
    preprint: "Preprint",
    thesis: "Thesis",
    other: "Other"
  };
  const LINK_LABELS = {
    pdf: "PDF", doi: "DOI", arxiv: "arXiv", code: "Code",
    slides: "Slides", poster: "Poster", video: "Video", project: "Project", url: "Web"
  };
  // Fields used only by this website — left out of the BibTeX shown to visitors.
  const PRIVATE_FIELDS = new Set([
    "selected", "thumbnail", "badge", "award", "pubtype", "venue", "shortvenue", "pdf", "code", "slides", "poster", "video", "project",
    "abstract", "file", "keywords"
  ]);

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
  const norm = (s) => s.toLowerCase().replace(/[^a-zà-ž]/g, "");

  /* ---------- BibTeX entry → publication object ---------- */

  function detectType(e) {
    const f = e.fields;
    if (f.pubtype) return f.pubtype.toLowerCase();
    switch (e.type) {
      case "article":
        return /arxiv|biorxiv|medrxiv|ssrn/i.test(f.journal || "") ? "preprint" : "journal";
      case "inproceedings":
      case "conference":
        return /workshop/i.test(f.booktitle || "") ? "workshop" : "conference";
      case "phdthesis":
      case "mastersthesis":
        return "thesis";
      case "unpublished":
        return "preprint";
      case "misc":
        return f.eprint || /arxiv/i.test(f.howpublished || "") ? "preprint" : "other";
      default:
        return "other";
    }
  }

  function venueOf(e) {
    const f = e.fields, c = BibTeX.clean;
    if (f.venue) return c(f.venue);   // website-only override of the displayed venue
    switch (e.type) {
      case "article": {
        let v = c(f.journal || "");
        if (f.volume) v += `, vol. ${c(f.volume)}`;
        if (f.number) v += `, no. ${c(f.number)}`;
        if (f.pages) v += `, pp. ${c(f.pages)}`;
        return v;
      }
      case "inproceedings":
      case "conference":
      case "incollection":
        return c(f.booktitle || "");
      case "phdthesis":
        return `PhD thesis, ${c(f.school || "")}`;
      case "mastersthesis":
        return `Master's thesis, ${c(f.school || "")}`;
      case "techreport":
        return `Technical report, ${c(f.institution || "")}`;
      case "book":
        return c(f.publisher || "");
      default:
        if (f.eprint) return `arXiv preprint arXiv:${f.eprint}`;
        return c(f.howpublished || f.journal || f.note || "");
    }
  }

  function linksOf(f) {
    const links = {};
    if (f.pdf) links.pdf = f.pdf;
    if (f.doi) links.doi = /^https?:/.test(f.doi) ? f.doi : `https://doi.org/${f.doi}`;
    if (f.eprint && (!f.archiveprefix || /arxiv/i.test(f.archiveprefix))) links.arxiv = `https://arxiv.org/abs/${f.eprint}`;
    for (const k of ["code", "slides", "poster", "video", "project"]) if (f[k]) links[k] = f[k];
    if (f.url && !Object.values(links).includes(f.url)) links.url = f.url;
    return links;
  }

  function bibtexOf(e) {
    const entries = Object.entries(e.fields).filter(([k]) => !PRIVATE_FIELDS.has(k));
    const w = Math.max(0, ...entries.map(([k]) => k.length));
    const lines = entries.map(([k, v]) => `  ${k.padEnd(w)} = {${k === "author" ? v.replace(/\*/g, "") : v}}`);
    return `@${e.type}{${e.key},\n${lines.join(",\n")}\n}`;
  }

  function toPub(e, index) {
    const f = e.fields;
    return {
      index,
      key: e.key,
      title: BibTeX.clean(f.title || "Untitled"),
      authors: BibTeX.splitAuthors(f.author || "").map(BibTeX.formatName),
      venue: venueOf(e),
      year: parseInt(f.year, 10) || 0,
      type: detectType(e),
      badge: f.badge ? BibTeX.clean(f.badge) : "",
      shortVenue: f.shortvenue ? BibTeX.clean(f.shortvenue) : "",
      award: f.award ? BibTeX.clean(f.award) : "",
      selected: /^(true|yes|1)$/i.test(f.selected || ""),
      thumb: f.thumbnail || "",
      links: linksOf(f),
      bibtex: bibtexOf(e)
    };
  }

  function fromBib(text) {
    return BibTeX.parse(text)
      .map(toPub)
      .sort((a, b) => b.year - a.year || a.index - b.index);
  }

  /* ---------- HTML ---------- */

  function authorHTML(name, me) {
    const clean = name.replace(/\*$/, "");
    const html = esc(clean) + (name.endsWith("*") ? "*" : "");
    return me.has(norm(clean)) ? `<span class="me">${html}</span>` : html;
  }

  // chips before the venue; the chip text is not repeated at the end of the venue
  function venueHTML(p) {
    let venue = p.venue, chips = "";
    if (p.shortVenue) {
      chips += `<span class="pub-chip">${esc(p.shortVenue)}</span>`;
      const tail = `, ${p.shortVenue}`;
      if (venue.endsWith(tail)) venue = venue.slice(0, -tail.length);
    }
    if (p.award) chips += `<span class="pub-chip pub-award">${esc(p.award)}</span>`;
    const badge = p.badge ? `<span class="pub-badge">${esc(p.badge)}</span>` : "";
    return chips + esc(venue) + badge;
  }

  function pubHTML(p, me) {
    const links = Object.entries(p.links)
      .map(([k, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${LINK_LABELS[k] || esc(k)}</a>`)
      .join("");
    const bib = `<button type="button" data-bib="${p.index}" aria-expanded="false">BibTeX</button>`;
    const thumb = p.thumb ? `<img class="pub-thumb" src="${esc(p.thumb)}" alt="" loading="lazy">` : "";
    // the title opens the paper itself
    const href = p.links.arxiv || p.links.pdf || p.links.doi || p.links.url;
    const title = href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title);
    return `<article id="pub-${esc(p.key)}" class="pub${p.thumb ? " has-thumb" : ""}" data-type="${esc(p.type)}" data-year="${p.year}"${p.selected ? " data-selected" : ""}>
  ${thumb}
  <div>
    <p class="pub-title">${title}</p>
    <p class="pub-authors">${p.authors.map((a) => authorHTML(a, me)).join(", ")}</p>
    <p class="pub-venue">${venueHTML(p)}</p>
    <div class="pub-links">${links}${bib}</div>
    <pre class="bibtex" id="bib-${p.index}">${esc(p.bibtex)}</pre>
  </div>
</article>`;
  }

  // Full list (all entries, grouped by year). Filtering happens in the browser.
  function listHTML(pubs, meNames) {
    const me = new Set((meNames || []).map(norm));
    let html = "", year = null;
    for (const p of pubs) {
      if (p.year !== year) {
        year = p.year;
        html += `<h3 class="pub-year" data-year="${year}">${year || "Undated"}</h3>\n`;
      }
      html += pubHTML(p, me) + "\n";
    }
    return html || `<p class="muted">No publications yet.</p>`;
  }

  // schema.org data so search engines understand the list
  function jsonLd(pubs, site) {
    return {
      "@context": "https://schema.org",
      "@graph": pubs.map((p) => {
        const item = {
          "@type": "ScholarlyArticle",
          name: p.title,
          author: p.authors.map((a) => ({ "@type": "Person", name: a.replace(/\*$/, "") })),
          isPartOf: p.venue || undefined
        };
        if (p.year) item.datePublished = String(p.year);
        const url = p.links.doi || p.links.pdf || p.links.arxiv || p.links.url;
        if (url) item.url = url;
        return item;
      })
    };
  }

  /* ---------- Build step: inject the list into index.html ---------- */

  const LIST_MARKERS = /(<!-- PUBLICATIONS:START -->)[\s\S]*?(<!-- PUBLICATIONS:END -->)/;
  const JSONLD_MARKER = "<!-- PUBLICATIONS:JSONLD -->";

  function buildPage(html, bibText, site) {
    const pubs = fromBib(bibText);
    if (!LIST_MARKERS.test(html)) throw new Error("PUBLICATIONS:START/END markers not found in index.html");
    html = html.replace(LIST_MARKERS, (m, start, end) => `${start}\n${listHTML(pubs, site.me)}${end}`);
    const ld = JSON.stringify(jsonLd(pubs, site), null, 2).replace(/</g, "\\u003c");
    html = html.replace(JSONLD_MARKER, () => `<script type="application/ld+json">\n${ld}\n  </script>`);
    return { html, count: pubs.length };
  }

  return { TYPE_LABELS, fromBib, listHTML, jsonLd, buildPage };
});
