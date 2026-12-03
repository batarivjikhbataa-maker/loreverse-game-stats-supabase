(function (root) {
  const esc = v =>
    String(v ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  function initMobileDrawer({ toggleId = "nav-drawer-toggle", drawerId = "mobile-nav-drawer", onNavigate } = {}) {
    const toggle = typeof document !== "undefined" ? document.getElementById(toggleId) : null;
    const drawer = typeof document !== "undefined" ? document.getElementById(drawerId) : null;
    if (!toggle || !drawer) return null;

    const setOpen = open => {
      drawer.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    };

    toggle.addEventListener("click", () => {
      setOpen(drawer.hidden);
    });

    drawer.querySelectorAll("[data-section], a.nav-btn").forEach(item => {
      item.addEventListener("click", () => {
        if (typeof onNavigate === "function" && item.dataset.section) {
          onNavigate(item.dataset.section);
        }
        setOpen(false);
      });
    });

    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && !drawer.hidden) {
        setOpen(false);
        toggle.focus();
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 920 && !drawer.hidden) {
        setOpen(false);
      }
    });

    return { setOpen };
  }

  function skeletonCardsHtml(count = 3) {
    return Array.from({ length: count })
      .map(
        () => `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton-box"></div>
          <div class="skeleton-line w-40"></div>
          <div class="skeleton-line h-lg w-90"></div>
          <div class="skeleton-line w-70"></div>
        </div>`
      )
      .join("");
  }

  function emptyStateHtml({ message, actionLabel = "", actionAttr = "", colSpanAll = true } = {}) {
    const spanStyle = colSpanAll ? ` style="grid-column:1/-1"` : "";
    const actionBtn =
      actionLabel && actionAttr
        ? `<button class="btn secondary sm" type="button" ${actionAttr}>${esc(actionLabel)}</button>`
        : "";
    return `<div class="empty-box"${spanStyle}><div>${esc(message || "Мэдээлэл олдсонгүй.")}</div>${actionBtn}</div>`;
  }

  function errorStateHtml({ message, retryId = "", colSpanAll = true } = {}) {
    const spanStyle = colSpanAll ? ` style="grid-column:1/-1"` : "";
    const retryBtn = retryId
      ? `<button class="btn secondary sm" type="button" id="${esc(retryId)}">Дахин оролдох</button>`
      : "";
    return `<div class="notice error"${spanStyle}><div style="margin-bottom:${retryBtn ? "8px" : "0"}">${esc(
      message || "Өгөгдөл ачаалахад алдаа гарлаа."
    )}</div>${retryBtn}</div>`;
  }

  function renderPagination(container, { page = 1, pageSize = 24, total = 0, onPageChange } = {}) {
    if (!container) return;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (total <= pageSize) {
      container.hidden = true;
      container.innerHTML = "";
      return;
    }
    container.hidden = false;
    const current = Math.min(Math.max(1, page), totalPages);
    const startItem = (current - 1) * pageSize + 1;
    const endItem = Math.min(total, current * pageSize);

    const pages = [];
    for (let p = 1; p <= totalPages; p++) {
      if (p === 1 || p === totalPages || Math.abs(p - current) <= 1) {
        pages.push(p);
      } else if (pages[pages.length - 1] !== "…") {
        pages.push("…");
      }
    }

    container.innerHTML = `
      <div class="small muted tabular">Нийт ${total} · ${startItem}–${endItem}</div>
      <div class="pagination-controls">
        <button class="btn secondary sm" type="button" data-page="${current - 1}" ${current <= 1 ? "disabled" : ""}>Өмнөх</button>
        ${pages
          .map(p =>
            p === "…"
              ? `<span class="small muted" style="padding:0 4px">…</span>`
              : `<button class="btn ${p === current ? "" : "secondary"} sm tabular" type="button" data-page="${p}" ${
                  p === current ? 'aria-current="page"' : ""
                }>${p}</button>`
          )
          .join("")}
        <button class="btn secondary sm" type="button" data-page="${current + 1}" ${current >= totalPages ? "disabled" : ""}>Дараах</button>
      </div>`;

    container.querySelectorAll("button[data-page]").forEach(btn => {
      btn.addEventListener("click", () => {
        const nextPage = Number(btn.dataset.page);
        if (Number.isInteger(nextPage) && nextPage >= 1 && nextPage <= totalPages && nextPage !== current) {
          if (typeof onPageChange === "function") onPageChange(nextPage);
        }
      });
    });
  }

  function bindImageFallbacks(scope = document) {
    if (!scope?.querySelectorAll) return;
    scope.querySelectorAll("img[data-fallback-text]").forEach(img => {
      if (img.dataset.fallbackBound === "1") return;
      img.dataset.fallbackBound = "1";
      img.addEventListener("error", () => {
        const parent = img.parentElement;
        if (!parent) return;
        const fallbackSrc = img.dataset.fallbackSrc || "";
        if (fallbackSrc && !img.dataset.fallbackAttempted) {
          img.dataset.fallbackAttempted = "1";
          img.src = fallbackSrc;
          return;
        }
        const title = img.dataset.fallbackText || img.alt || "Зураг ачаалагдсангүй";
        img.remove();
        const box = document.createElement("div");
        box.className = "thumb-fallback";
        const label = document.createElement("div");
        label.className = "thumb-fallback-title";
        label.textContent = title;
        const sub = document.createElement("div");
        sub.className = "small muted";
        sub.textContent = "Зураг түр ачаалагдахгүй байна";
        box.append(label, sub);
        parent.appendChild(box);
      });
    });
  }

  root.LoreverseUI = {
    initMobileDrawer,
    skeletonCardsHtml,
    emptyStateHtml,
    errorStateHtml,
    renderPagination,
    bindImageFallbacks
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
