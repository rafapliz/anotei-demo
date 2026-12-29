(() => {
  const SCROLL_KEY = "anotei_invoices_scroll";

  function saveScroll() {
    try {
      window.sessionStorage.setItem(SCROLL_KEY, String(window.scrollY || 0));
    } catch (_err) {
      // sessionStorage indisponível
    }
  }

  function restoreScrollFallback() {
    try {
      const raw = window.sessionStorage.getItem(SCROLL_KEY);
      if (raw === null) return;
      window.sessionStorage.removeItem(SCROLL_KEY);
      const y = Number.parseInt(raw, 10);
      if (!Number.isFinite(y) || y <= 0) return;
      const hashId = window.location.hash ? window.location.hash.slice(1) : "";
      const hasAnchor = Boolean(hashId && document.getElementById(hashId));
      if (!hasAnchor || window.scrollY === 0) {
        window.scrollTo(0, y);
      }
    } catch (_err) {
      // sessionStorage indisponível
    }
  }

  restoreScrollFallback();

  // Troca de cartão sem recarregar quando os painéis já estão na página
  const pickerItems = Array.from(document.querySelectorAll("[data-card-picker-item]"));
  const detailPanels = Array.from(document.querySelectorAll("[data-card-detail-panel]"));
  if (pickerItems.length && detailPanels.length) {
    pickerItems.forEach((item) => {
      item.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
          return;
        }
        const key = item.dataset.cardKey || "";
        const target = detailPanels.find((panel) => panel.dataset.cardKey === key);
        if (!target) return;
        event.preventDefault();
        pickerItems.forEach((btn) => {
          const active = btn.dataset.cardKey === key;
          btn.classList.toggle("is-selected", active);
          btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
        detailPanels.forEach((panel) => {
          panel.hidden = panel.dataset.cardKey !== key;
        });
        const href = item.getAttribute("href");
        if (href && window.history && typeof window.history.replaceState === "function") {
          window.history.replaceState(null, "", href);
        }
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  document.querySelectorAll("[data-invoice-cycle-form]").forEach((form) => {
    form.addEventListener("submit", saveScroll);
    const select = form.querySelector("[data-invoice-cycle-select]");
    if (select) {
      select.addEventListener("change", () => {
        saveScroll();
        if (typeof form.requestSubmit === "function") {
          form.requestSubmit();
        } else {
          form.submit();
        }
      });
    }
  });
})();
