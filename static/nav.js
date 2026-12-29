(() => {
  const shell = document.querySelector("[data-app-shell]");
  const sidebar = document.querySelector("#sidebar");
  const backdrop = document.querySelector("[data-sidebar-backdrop]");
  const toggleBtn = document.querySelector("#nav-toggle");
  const closeBtn = document.querySelector("[data-sidebar-close]");
  const nav = document.querySelector("#main-nav");
  const storageKey = "anotei-sidebar-collapsed";
  const mobileQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 900px)")
      : null;

  const isMobile = () => (mobileQuery ? mobileQuery.matches : window.innerWidth <= 900);
  const notificationMenu = document.querySelector("#notification-menu, [data-notification-menu]");
  const focusableSelector =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

  const trapFocus = (container, event) => {
    if (event.key !== "Tab") return;
    const focusables = Array.from(container.querySelectorAll(focusableSelector)).filter(
      (el) => el.offsetParent !== null
    );
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (shell && sidebar && toggleBtn) {
    const savedCollapsed = localStorage.getItem(storageKey) === "1";
    if (!isMobile() && savedCollapsed) {
      shell.classList.add("sidebar-collapsed");
    }

    const isDrawerOpen = () => sidebar.classList.contains("is-open");

    const setDrawerOpen = (open) => {
      const next = Boolean(open);
      sidebar.classList.toggle("is-open", next);
      if (backdrop) backdrop.hidden = !next;
      toggleBtn.setAttribute("aria-expanded", next ? "true" : "false");
      document.body.style.overflow = next ? "hidden" : "";
      if (next) {
        if (notificationMenu) notificationMenu.open = false;
        const target = closeBtn || sidebar.querySelector(focusableSelector);
        if (target) target.focus();
      }
    };

    toggleBtn.addEventListener("click", () => {
      if (isMobile()) {
        setDrawerOpen(!isDrawerOpen());
      } else {
        const collapsed = shell.classList.toggle("sidebar-collapsed");
        localStorage.setItem(storageKey, collapsed ? "1" : "0");
        toggleBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      }
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        setDrawerOpen(false);
        toggleBtn.focus();
      });
    }

    if (backdrop) {
      backdrop.addEventListener("click", () => {
        setDrawerOpen(false);
        toggleBtn.focus();
      });
    }

    if (nav) {
      nav.addEventListener("click", (event) => {
        if (!(event.target instanceof Element)) return;
        if (isMobile() && event.target.closest("a[href]")) {
          setDrawerOpen(false);
        }
      });
    }

    document.addEventListener("keydown", (event) => {
      if (isDrawerOpen()) {
        if (event.key === "Escape") {
          setDrawerOpen(false);
          toggleBtn.focus();
          return;
        }
        trapFocus(sidebar, event);
      }
    });

    const onViewportChange = () => {
      if (!isMobile()) {
        setDrawerOpen(false);
        const collapsed = localStorage.getItem(storageKey) === "1";
        shell.classList.toggle("sidebar-collapsed", collapsed);
      } else {
        shell.classList.remove("sidebar-collapsed");
      }
    };

    if (mobileQuery) {
      if (typeof mobileQuery.addEventListener === "function") {
        mobileQuery.addEventListener("change", onViewportChange);
      } else if (typeof mobileQuery.addListener === "function") {
        mobileQuery.addListener(onViewportChange);
      }
    }
    window.addEventListener("resize", onViewportChange);
  }

  // Seletor de período na barra superior: preserva outros parâmetros da URL
  document.querySelectorAll("[data-period-switcher]").forEach((select) => {
    select.addEventListener("change", () => {
      const value = select.value;
      if (!value) return;
      const url = new URL(window.location.href);
      url.searchParams.set("periodo", value);
      url.searchParams.delete("pagina");
      if (value !== "personalizado") {
        url.searchParams.delete("data_inicio");
        url.searchParams.delete("data_fim");
      }
      window.location.assign(url.toString());
    });
  });

  // Painéis laterais (drawers), ex: filtros do Painel
  let lastDrawerTrigger = null;
  const openDrawer = (drawer, trigger) => {
    const backdropEl = document.querySelector(`[data-drawer-backdrop="${drawer.id}"]`);
    lastDrawerTrigger = trigger || document.activeElement;
    drawer.hidden = false;
    if (backdropEl) backdropEl.hidden = false;
    requestAnimationFrame(() => drawer.classList.add("is-open"));
    document.body.style.overflow = "hidden";
    const first = drawer.querySelector("[data-drawer-close], " + focusableSelector);
    if (first) first.focus();
  };

  const closeDrawer = (drawer) => {
    const backdropEl = document.querySelector(`[data-drawer-backdrop="${drawer.id}"]`);
    drawer.classList.remove("is-open");
    drawer.hidden = true;
    if (backdropEl) backdropEl.hidden = true;
    document.body.style.overflow = "";
    if (lastDrawerTrigger && typeof lastDrawerTrigger.focus === "function") {
      lastDrawerTrigger.focus();
    }
  };

  document.querySelectorAll("[data-drawer-open]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-drawer-open");
      const drawer = id ? document.getElementById(id) : null;
      if (drawer) openDrawer(drawer, btn);
    });
  });

  document.querySelectorAll("[data-drawer-close]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const drawer = btn.closest(".drawer");
      if (drawer) closeDrawer(drawer);
    });
  });

  document.querySelectorAll("[data-drawer-backdrop]").forEach((backdropEl) => {
    backdropEl.addEventListener("click", () => {
      const id = backdropEl.getAttribute("data-drawer-backdrop");
      const drawer = id ? document.getElementById(id) : null;
      if (drawer) closeDrawer(drawer);
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      document.querySelectorAll(".help-popover[open]").forEach((popover) => {
        popover.open = false;
      });
    }
    const open = document.querySelector(".drawer.is-open");
    if (!open) return;
    if (event.key === "Escape") {
      closeDrawer(open);
      return;
    }
    trapFocus(open, event);
  });

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    document.querySelectorAll(".help-popover[open]").forEach((popover) => {
      if (!popover.contains(event.target)) popover.open = false;
    });
    document.querySelectorAll(".action-menu[open]").forEach((menu) => {
      if (!menu.contains(event.target)) menu.open = false;
    });
  });
  // Fallback para logos de banco que falharem ao carregar (tenta local antes do monograma)
  document.querySelectorAll("[data-bank-logo]").forEach((img) => {
    const showFallback = () => {
      const localUrl = img.getAttribute("data-fallback-url");
      if (localUrl && img.dataset.triedFallback !== "1") {
        img.dataset.triedFallback = "1";
        img.src = localUrl;
        return;
      }
      img.hidden = true;
      const fb = img.parentElement?.querySelector(".bank-logo-fallback");
      if (fb) fb.hidden = false;
    };
    if (img.complete && img.naturalWidth === 0) {
      showFallback();
    } else {
      img.addEventListener("error", showFallback);
    }
  });
})();
