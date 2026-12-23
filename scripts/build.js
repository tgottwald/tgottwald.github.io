#!/usr/bin/env node
/*
 * Build the deployable site into _site/:
 *   - copies all site files
 *   - writes the publication list from publications.bib directly into index.html
 *     (so Google Scholar, link previews and visitors without JavaScript see it)
 *
 * Runs automatically on GitHub (.github/workflows/deploy.yml).
 * Locally (needs Node 18+):  node scripts/build.js   then serve the _site folder.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "_site");
// Top-level entries that are not part of the website
const EXCLUDE = new Set([".git", ".github", ".claude", "_site", "scripts", "node_modules", "README.md", "lychee.toml", ".gitignore"]);

// 1. Copy the site
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
// Copy entry by entry: cpSync refuses to copy a folder into its own subfolder.
for (const entry of fs.readdirSync(ROOT)) {
  if (!EXCLUDE.has(entry)) {
    fs.cpSync(path.join(ROOT, entry), path.join(OUT, entry), { recursive: true });
  }
}

// 2. Read settings from js/config.js (it assigns window.SITE)
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8"), sandbox);
const site = sandbox.window.SITE;

// 3. Pre-render the publications into index.html
const Publications = require(path.join(ROOT, "js", "publications.js"));
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const bib = fs.readFileSync(path.join(ROOT, site.bibFile), "utf8");
const result = Publications.buildPage(html, bib, site);
fs.writeFileSync(path.join(OUT, "index.html"), result.html);

console.log(`Built _site/ with ${result.count} publications.`);
