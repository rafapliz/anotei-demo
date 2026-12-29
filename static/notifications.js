(() => {
  const menu = document.querySelector("[data-notification-menu]");
  if (!menu) return;

  const badge = menu.querySelector("[data-notification-count]");
  const list = menu.querySelector("[data-notification-list]");
  const status = menu.querySelector("[data-notification-status]");
  const markAllButton = menu.querySelector("[data-mark-all-read]");
  const csrfToken = menu.dataset.csrfToken;
  let loading = false;

  const setCount = (value) => {
    const count = Math.max(0, Number(value) || 0);
    badge.textContent = count > 9 ? "9+" : count > 0 ? String(count) : "";
    badge.hidden = count === 0;
    menu.toggleAttribute("data-has-unread", count > 0);
    menu.querySelector("summary").setAttribute(
      "aria-label",
      count
        ? `Notificações, ${count} ${count === 1 ? "não lida" : "não lidas"}`
        : "Notificações, nenhuma não lida",
    );
  };

  const updateCount = async () => {
    try {
      const response = await fetch("/notificacoes/resumo", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) return;
      const data = await response.json();
      setCount(data.nao_lidas);
    } catch {
      // A indisponibilidade temporária não deve interromper a navegação.
    }
  };

  const markRead = async (url) => {
    const body = new URLSearchParams({ csrf_token: csrfToken });
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!response.ok) throw new Error("Falha ao atualizar notificações.");
  };

  const safeNotificationLink = (value) => {
    if (!value) return null;
    try {
      const url = new URL(value, window.location.origin);
      return url.origin === window.location.origin ? url : null;
    } catch {
      return null;
    }
  };

  const loadNotifications = async () => {
    if (loading) return;
    loading = true;
    status.textContent = "Carregando notificações…";
    list.replaceChildren();
    try {
      const response = await fetch("/notificacoes/lista", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Falha ao carregar notificações.");
      const data = await response.json();
      const entries = data.notificacoes || [];
      for (const notification of entries) {
        const item = document.createElement("li");
        item.className = notification.lida
          ? "notification-item"
          : "notification-item notification-unread";
        const title = document.createElement("h3");
        title.textContent = notification.titulo;
        const message = document.createElement("p");
        message.textContent = notification.mensagem;
        const time = document.createElement("time");
        time.textContent = notification.tempo;
        item.append(title, message, time);

        const link = safeNotificationLink(notification.link);
        if (link) {
          const anchor = document.createElement("a");
          anchor.href = `${link.pathname}${link.search}${link.hash}`;
          anchor.textContent = "Abrir";
          item.append(anchor);
        }
        if (!notification.lida) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "text-button";
          button.textContent = "Marcar como lida";
          button.addEventListener("click", async () => {
            button.disabled = true;
            try {
              await markRead(`/notificacoes/${notification.id}/ler`);
              await Promise.all([loadNotifications(), updateCount()]);
            } catch {
              button.disabled = false;
              status.textContent = "Não foi possível atualizar a notificação.";
            }
          });
          item.append(button);
        }
        list.append(item);
      }
      status.textContent = entries.length
        ? ""
        : "Você não tem notificações recentes.";
      markAllButton.disabled = !entries.some((entry) => !entry.lida);
    } catch {
      status.textContent = "Não foi possível carregar as notificações.";
    } finally {
      loading = false;
    }
  };

  menu.addEventListener("toggle", () => {
    if (menu.open) loadNotifications();
  });
  markAllButton.addEventListener("click", async () => {
    markAllButton.disabled = true;
    try {
      await markRead("/notificacoes/ler-todas");
      setCount(0);
      await Promise.all([loadNotifications(), updateCount()]);
    } catch {
      markAllButton.disabled = false;
      status.textContent = "Não foi possível atualizar as notificações.";
    }
  });

  document.querySelectorAll("[data-open-notifications]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      menu.open = true;
      menu.querySelector("summary").focus();
    });
  });

  const toast = document.querySelector("[data-notification-toast]");
  if (toast) {
    const dismiss = () => toast.remove();
    toast
      .querySelector("[data-dismiss-notification-toast]")
      .addEventListener("click", dismiss);
    window.setTimeout(dismiss, 8000);
  }

  updateCount();
  window.setInterval(updateCount, 60_000);
})();
