import { el } from "./util.js";
import { icon } from "./icons.js";
import * as E from "./test-engine.js";

/**
 * Page buttons for a list. `info` comes from E.paginate (page, pageCount, from, to, total).
 * Returns null when everything fits on one page. onPage(n) is called with the page to show.
 */
export function renderPagination({ page, pageCount, from, to, total, onPage }) {
  if (pageCount <= 1) return null;
  const go = (target, props, ...children) =>
    el("button", { type: "button", dataset: { page: String(target) }, onclick: () => onPage(target), ...props }, ...children);

  return el("nav", { className: "pagination", "aria-label": "Pagination" },
    el("span", { className: "muted page-info", textContent: `Showing ${from}–${to} of ${total}` }),
    el("div", { className: "page-buttons" },
      go(Math.max(1, page - 1), { className: "page-btn page-prev", disabled: page <= 1, "aria-label": "Previous page" }, icon("chevron", { size: 18 }), "Previous"),
      ...E.pageWindow(page, pageCount).map((n) => n === "…"
        ? el("span", { className: "page-gap", "aria-hidden": "true", textContent: "…" })
        : go(n, { className: `page-btn${n === page ? " is-current" : ""}`, "aria-label": `Page ${n}`, ...(n === page ? { "aria-current": "page" } : {}) }, String(n))),
      go(Math.min(pageCount, page + 1), { className: "page-btn page-next", disabled: page >= pageCount, "aria-label": "Next page" }, "Next", icon("chevron", { size: 18 }))));
}
