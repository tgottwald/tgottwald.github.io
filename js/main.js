(function () {
  "use strict";

  const list = document.getElementById("pub-list");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));

  /* ---------- Publications ----------
     On the deployed site the list is already in the HTML (pre-rendered by
     scripts/build.js), so search engines and Google Scholar can read it.
     Locally (no build), it is rendered here from publications.bib. */

  function applyFilter(filter) {
    const pubs = [...list.querySelectorAll(".pub")];
    for (const p of pubs) {
      p.hidden = !(filter === "all" ||
        (filter === "selected" ? p.hasAttribute("data-selected") : p.dataset.type === filter));
    }
    for (const h of list.querySelectorAll(".pub-year")) {
      h.hidden = !pubs.some((p) => !p.hidden && p.dataset.year === h.dataset.year);
    }
    // the first visible year heading should not have a top margin
    list.querySelectorAll(".pub-year.first").forEach((h) => h.classList.remove("first"));
    const first = list.querySelector(".pub-year:not([hidden])");
    if (first) first.classList.add("first");
  }

  function initFilters() {
    const box = document.querySelector(".filters");
    const pubs = [...list.querySelectorAll(".pub")];
    if (!pubs.length) return;
    const count = (fn) => pubs.filter(fn).length;
    const buttons = [];
    const nSelected = count((p) => p.hasAttribute("data-selected"));
    if (nSelected && nSelected < pubs.length) buttons.push(["selected", `★ Selected (${nSelected})`]);
    buttons.push(["all", `All (${pubs.length})`]);
    for (const [t, label] of Object.entries(Publications.TYPE_LABELS)) {
      const n = count((p) => p.dataset.type === t);
      // skip types that match nothing, or everything (then the button would just repeat "All")
      if (n && n < pubs.length) buttons.push([t, `${label} (${n})`]);
    }
    const initial = buttons[0][0];
    // a single "All" button filters nothing, so hide the row until there is something to choose
    box.hidden = buttons.length < 2;
    box.innerHTML = buttons
      .map(([t, label]) => `<button type="button" data-filter="${t}" aria-pressed="${t === initial}">${label}</button>`)
      .join("");
    box.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-filter]");
      if (!btn) return;
      box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === btn));
      applyFilter(btn.dataset.filter);
    });
    applyFilter(initial);
  }

  async function renderFromBib() {
    try {
      const res = await fetch(window.SITE.bibFile, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const pubs = Publications.fromBib(await res.text());
      list.innerHTML = Publications.listHTML(pubs, window.SITE.me);
      initFilters();
    } catch (err) {
      const hint = location.protocol === "file:"
        ? "Browsers block loading files when the page is opened directly. Start a local server (see README) and open http://localhost:8000."
        : `Could not load ${esc(window.SITE.bibFile)} (${esc(err.message)}).`;
      list.innerHTML = `<p class="pub-error">${hint}</p>`;
      console.error(err);
    }
  }

  if (list.querySelector(".pub")) initFilters();   // pre-rendered
  else renderFromBib();                             // local preview

  // BibTeX toggles
  list.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-bib]");
    if (!btn) return;
    const pre = document.getElementById("bib-" + btn.dataset.bib);
    const open = pre.classList.toggle("open");
    btn.setAttribute("aria-expanded", open);
  });

  /* ---------- Page behaviour ---------- */

  // Email: assembled at runtime so the address never appears in the HTML source
  document.querySelectorAll("a.js-email").forEach((a) => {
    const addr = a.dataset.user + "@" + a.dataset.domain;
    a.href = "mailto:" + addr;
    a.title = addr;
  });

  // Mobile nav
  const toggle = document.querySelector(".nav-toggle");
  const navLinks = document.querySelector(".nav-links");
  toggle.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open);
  });
  const closeMenu = () => {
    navLinks.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
  };
  navLinks.addEventListener("click", (e) => {
    if (e.target.tagName === "A") closeMenu();
  });
  // close the mobile menu when tapping elsewhere or pressing Escape
  document.addEventListener("click", (e) => {
    if (navLinks.classList.contains("open") && !e.target.closest(".nav")) closeMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });

  // Highlight current section in nav
  const navAnchors = [...navLinks.querySelectorAll("a")];
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        navAnchors.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + entry.target.id));
      }
    });
  }, { rootMargin: "-40% 0px -55% 0px" });
  document.querySelectorAll("main section[id]").forEach((s) => observer.observe(s));

  // Fade sections in as they are scrolled into view (only those below the first screen)
  const reveal = new IntersectionObserver((entries) => {
    entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      target.classList.remove("reveal");
      reveal.unobserve(target);
    });
  }, { rootMargin: "0px 0px -40px 0px" });
  document.querySelectorAll("main > section").forEach((s) => {
    if (s.getBoundingClientRect().top < window.innerHeight) return;
    s.classList.add("reveal");
    reveal.observe(s);
    requestAnimationFrame(() => s.classList.add("reveal-run"));
  });

  document.getElementById("year").textContent = new Date().getFullYear();
})();
