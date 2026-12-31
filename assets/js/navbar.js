// A responsive top menu, like a Bootstrap navbar: with room for it, the menu and the user controls sit in one row; when they do
// not fit, they fold into a panel that a "hamburger" button opens and closes (with a short slide). Whether they fit is measured
// (so it also depends on how many items the user's roles give them), not guessed from fixed screen widths.
//
//   <header class="topbar">
//     <a id="brand">…</a>
//     <button id="nav-toggle" class="navbar-toggler" aria-controls="topbar-collapse" aria-expanded="false">…</button>
//     <div id="topbar-collapse" class="topbar-collapse"><div class="topbar-collapse-inner"><nav id="nav">…</nav> …user controls… </div></div>
//   </header>
//
// The class is-collapsed on the header says "folded". The panel closes after a choice, with Esc, and with a click outside it.

export function setupNavbar({ header, toggler, collapse, nav, brand }) {
  let open = false;
  let lastWidth = -1;

  function setOpen(value, { focus = false } = {}) {
    open = value;
    collapse.classList.toggle("show", value);
    toggler.setAttribute("aria-expanded", String(value));
    if (!value && focus) toggler.focus();
  }

  /** Expanded if everything fits in one row, otherwise folded. */
  function fit() {
    if (!header.clientWidth) return; // the menu is hidden (a page may hide it)
    header.classList.remove("is-collapsed"); // try the full row first
    const fits = header.scrollWidth <= header.clientWidth + 1;
    header.classList.toggle("is-collapsed", !fits);
    if (fits) setOpen(false);
    lastWidth = header.clientWidth;
  }

  toggler.addEventListener("click", () => setOpen(!open));
  nav.addEventListener("click", (e) => { if (e.target.closest("button")) setOpen(false); }); // a page was chosen
  brand?.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open && header.classList.contains("is-collapsed")) setOpen(false, { focus: true }); });
  document.addEventListener("click", (e) => { if (open && !header.contains(e.target)) setOpen(false); });

  try { // only a change of width needs a new measurement (opening the panel changes the height)
    new ResizeObserver(() => { if (header.clientWidth !== lastWidth) fit(); }).observe(header);
  } catch { window.addEventListener("resize", fit); }
  document.fonts?.ready.then(fit); // the text is a little wider once the font has loaded
  fit();
  return { refit: fit, close: () => setOpen(false) };
}
