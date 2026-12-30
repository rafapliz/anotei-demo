(function () {
  var root = document.querySelector("[data-ai-widget]");
  if (!root) return;

  var STORAGE_KEY = "anotei-assistant-history-v1";
  var aiEnabled = root.getAttribute("data-ai-enabled") === "1";
  var csrfToken = root.getAttribute("data-csrf-token") || "";
  var pagePath = root.getAttribute("data-page-path") || window.location.pathname || "/";
  var toggleBtn = root.querySelector("[data-ai-widget-toggle]");
  var panel = root.querySelector("[data-ai-widget-panel]");
  var closeBtn = root.querySelector("[data-ai-widget-close]");
  var messagesEl = root.querySelector("[data-ai-widget-messages]");
  var emptyEl = root.querySelector("[data-ai-widget-empty]");
  var errorEl = root.querySelector("[data-ai-widget-error]");
  var input = root.querySelector("[data-ai-widget-input]");
  var submitBtn = root.querySelector("[data-ai-widget-submit]");
  var chips = root.querySelectorAll("[data-ai-widget-chip]");

  var history = [];
  var sending = false;
  var typingNode = null;

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInline(raw) {
    var escaped = escapeHtml(raw);
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    escaped = escaped.replace(
      /(-?R\$\s?\d{1,3}(?:\.\d{3})*,\d{2})/g,
      '<strong class="assistant-money">$1</strong>'
    );
    return escaped;
  }

  function renderMarkdownSafe(text) {
    var lines = String(text || "").split(/\r?\n/);
    var html = [];
    var inList = false;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      var listMatch = line.match(/^[-*•]\s+(.+)$/);
      if (listMatch) {
        if (!inList) {
          html.push('<ul class="assistant-list">');
          inList = true;
        }
        html.push("<li>" + formatInline(listMatch[1]) + "</li>");
      } else {
        if (inList) {
          html.push("</ul>");
          inList = false;
        }
        if (line) {
          html.push("<p>" + formatInline(line) + "</p>");
        }
      }
    }
    if (inList) html.push("</ul>");
    return html.join("");
  }

  function saveHistory() {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(-20)));
    } catch (_err) {
      // Ignora indisponibilidade de sessionStorage.
    }
  }

  function loadHistory() {
    try {
      var raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (item) {
        return (
          item &&
          (item.role === "user" || item.role === "assistant") &&
          typeof item.content === "string" &&
          item.content.trim()
        );
      });
    } catch (_err) {
      return [];
    }
  }

  function showError(message) {
    if (!errorEl) return;
    if (!message) {
      errorEl.hidden = true;
      errorEl.textContent = "";
      return;
    }
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function renderMessages() {
    if (!messagesEl) return;
    Array.prototype.slice
      .call(messagesEl.querySelectorAll(".assistant-bubble"))
      .forEach(function (node) {
        node.remove();
      });

    if (emptyEl) emptyEl.hidden = history.length > 0 || sending;

    history.forEach(function (item) {
      var bubble = document.createElement("article");
      bubble.className = "assistant-bubble ai-widget-bubble is-" + (item.role === "user" ? "user" : "bot");
      var bodyEl = document.createElement("div");
      bodyEl.className = "assistant-bubble-body";
      if (item.role === "user") {
        bodyEl.textContent = item.content;
      } else {
        bodyEl.innerHTML = renderMarkdownSafe(item.content);
      }
      bubble.appendChild(bodyEl);
      messagesEl.appendChild(bubble);
    });
    if (typingNode && sending) {
      messagesEl.appendChild(typingNode);
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function setBusy(isBusy) {
    sending = isBusy;
    if (input) input.disabled = !aiEnabled || isBusy;
    if (submitBtn) submitBtn.disabled = !aiEnabled || isBusy;
    chips.forEach(function (chip) {
      chip.disabled = !aiEnabled || isBusy;
    });
    if (isBusy) {
      if (!typingNode) {
        typingNode = document.createElement("div");
        typingNode.className = "ai-widget-typing";
        typingNode.setAttribute("role", "status");
        typingNode.textContent = "Pensando...";
      }
      if (emptyEl) emptyEl.hidden = true;
      if (messagesEl) {
        messagesEl.appendChild(typingNode);
        messagesEl.scrollTop = messagesEl.scrollHeight;
      }
    } else if (typingNode && typingNode.parentNode) {
      typingNode.parentNode.removeChild(typingNode);
    }
  }

  function openPanel() {
    if (!panel || !toggleBtn) return;
    history = loadHistory();
    renderMessages();
    panel.hidden = false;
    toggleBtn.setAttribute("aria-expanded", "true");
    root.classList.add("is-open");
    if (input && aiEnabled) {
      window.setTimeout(function () {
        input.focus();
      }, 40);
    }
  }

  function closePanel() {
    if (!panel || !toggleBtn) return;
    panel.hidden = true;
    toggleBtn.setAttribute("aria-expanded", "false");
    root.classList.remove("is-open");
    toggleBtn.focus();
  }

  function sendQuestion(text) {
    if (!aiEnabled || sending) return;
    var question = String(text || "").trim();
    if (!question) {
      showError("Digite uma pergunta antes de enviar.");
      return;
    }
    showError("");
    history = loadHistory();
    var priorHistory = history.slice(-6);
    history.push({ role: "user", content: question });
    saveHistory();
    if (input) input.value = "";
    setBusy(true);
    renderMessages();

    window
      .fetch("/api/assistente/perguntar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        credentials: "same-origin",
        body: JSON.stringify({
          pergunta: question,
          historico: priorHistory,
          pagina: pagePath,
          csrf_token: csrfToken,
        }),
      })
      .then(function (resp) {
        return resp
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            if (!resp.ok) {
              throw new Error(data.detail || "Não foi possível obter uma resposta agora.");
            }
            return data;
          });
      })
      .then(function (data) {
        history.push({
          role: "assistant",
          content: data.resposta || "Não recebi uma resposta válida.",
        });
        saveHistory();
      })
      .catch(function (err) {
        history.pop();
        saveHistory();
        showError(err && err.message ? err.message : "Erro ao consultar o assistente.");
      })
      .finally(function () {
        setBusy(false);
        renderMessages();
        if (input && aiEnabled && panel && !panel.hidden) input.focus();
      });
  }

  if (toggleBtn) {
    toggleBtn.addEventListener("click", function () {
      if (panel && !panel.hidden) {
        closePanel();
      } else {
        openPanel();
      }
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", closePanel);
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && panel && !panel.hidden) {
      closePanel();
    }
  });

  if (submitBtn) {
    submitBtn.addEventListener("click", function () {
      sendQuestion(input ? input.value : "");
    });
  }

  if (input) {
    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        sendQuestion(input.value);
      }
    });
  }

  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      var q = chip.getAttribute("data-ai-widget-chip") || "";
      if (q) sendQuestion(q);
    });
  });
})();
