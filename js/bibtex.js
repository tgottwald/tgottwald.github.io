/*
 * Minimal BibTeX parser for the publication list.
 * Handles @type{key, field = {…} | "…" | number, …}, nested braces,
 * common LaTeX accents (\"u, \'e, {\ss}, …) and "Last, First and …" author lists.
 * Works in the browser (window.BibTeX) and in Node (require) for the build step.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BibTeX = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  function parse(src) {
    const entries = [];
    let i = 0;
    while (true) {
      const at = src.indexOf("@", i);
      if (at < 0) break;
      const m = /^@\s*([A-Za-z]+)\s*\{/.exec(src.slice(at));
      if (!m) { i = at + 1; continue; }
      const type = m[1].toLowerCase();
      const start = at + m[0].length - 1; // position of "{"
      let depth = 0, k = start;
      for (; k < src.length; k++) {
        if (src[k] === "{") depth++;
        else if (src[k] === "}" && --depth === 0) break;
      }
      const body = src.slice(start + 1, k);
      i = k + 1;
      if (type === "comment" || type === "preamble" || type === "string") continue;
      const comma = body.indexOf(",");
      if (comma < 0) continue;
      entries.push({ type, key: body.slice(0, comma).trim(), fields: parseFields(body.slice(comma + 1)) });
    }
    return entries;
  }

  function parseFields(s) {
    const fields = {};
    let i = 0;
    const n = s.length;
    while (i < n) {
      while (i < n && /[\s,]/.test(s[i])) i++;
      const m = /^([A-Za-z0-9_\-:.]+)\s*=\s*/.exec(s.slice(i));
      if (!m) break;
      const name = m[1].toLowerCase();
      i += m[0].length;
      let val = "";
      if (s[i] === "{") {
        let d = 0;
        const st = i;
        for (; i < n; i++) {
          if (s[i] === "{") d++;
          else if (s[i] === "}" && --d === 0) { i++; break; }
        }
        val = s.slice(st + 1, i - 1);
      } else if (s[i] === '"') {
        const st = ++i;
        let d = 0;
        for (; i < n; i++) {
          if (s[i] === "{") d++;
          else if (s[i] === "}") d--;
          else if (s[i] === '"' && d === 0) break;
        }
        val = s.slice(st, i);
        i++;
      } else {
        const m2 = /^[^,}\s]+/.exec(s.slice(i));
        val = m2 ? m2[0] : "";
        i += val.length;
      }
      fields[name] = val.replace(/\s+/g, " ").trim();
    }
    return fields;
  }

  const ACCENTS = {
    '"': { a: "ä", o: "ö", u: "ü", e: "ë", i: "ï", A: "Ä", O: "Ö", U: "Ü" },
    "'": { a: "á", e: "é", i: "í", o: "ó", u: "ú", y: "ý", c: "ć", n: "ń", s: "ś", z: "ź", E: "É", A: "Á" },
    "`": { a: "à", e: "è", i: "ì", o: "ò", u: "ù", E: "È" },
    "^": { a: "â", e: "ê", i: "î", o: "ô", u: "û" },
    "~": { a: "ã", n: "ñ", o: "õ", N: "Ñ" },
    c: { c: "ç", C: "Ç", s: "ş" },
    v: { c: "č", s: "š", z: "ž", r: "ř", e: "ě", C: "Č", S: "Š", Z: "Ž" }
  };

  // LaTeX → plain text
  function clean(s) {
    return String(s)
      .replace(/\\(["'`^~])\s*\{?\s*\\?([A-Za-z])\s*\}?/g, (m, a, l) => (ACCENTS[a] && ACCENTS[a][l]) || l)
      .replace(/\\([cv])\s*\{\s*([A-Za-z])\s*\}/g, (m, a, l) => (ACCENTS[a] && ACCENTS[a][l]) || l)
      .replace(/\\ss(?![A-Za-z])\s*/g, "ß")
      .replace(/\\o(?![A-Za-z])\s*/g, "ø")
      .replace(/\\aa(?![A-Za-z])\s*/g, "å")
      .replace(/\\l(?![A-Za-z])\s*/g, "ł")
      .replace(/\\([&%_$#])/g, "$1")
      .replace(/---/g, "—")
      .replace(/--/g, "–")
      .replace(/~/g, " ")
      .replace(/\\[A-Za-z]+\s*/g, "")
      .replace(/[{}]/g, "")
      .trim();
  }

  // Split at top-level " and " (ignores "and" inside braces, e.g. {Smith and Sons})
  function splitAuthors(s) {
    const out = [];
    let depth = 0, cur = "";
    const words = s.split(/(\s+and\s+|[{}])/i);
    for (const w of words) {
      if (w === "{") depth++;
      if (w === "}") depth--;
      if (depth === 0 && /^\s+and\s+$/i.test(w)) { out.push(cur); cur = ""; }
      else cur += w;
    }
    out.push(cur);
    return out.map((a) => a.trim()).filter(Boolean);
  }

  // "Last, First" → "First Last". A trailing * (equal contribution) is kept.
  function formatName(a) {
    const star = /\*\s*$/.test(a) ? "*" : "";
    a = a.replace(/\*\s*$/, "").trim();
    const parts = [];
    let depth = 0, cur = "";
    for (const ch of a) {
      if (ch === "{") depth++;
      if (ch === "}") depth--;
      if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
    }
    parts.push(cur);
    let name;
    if (parts.length === 1) name = parts[0];
    else if (parts.length === 2) name = parts[1] + " " + parts[0];        // Last, First
    else name = parts[2] + " " + parts[0] + ", " + parts[1];               // Last, Jr, First
    return clean(name).replace(/\s+/g, " ") + star;
  }

  return { parse, clean, splitAuthors, formatName };
});
