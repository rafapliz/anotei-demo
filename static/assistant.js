(function () {
  var root = document.querySelector("[data-assistant-root]");
  if (!root) return;

  var STORAGE_KEY = "anotei-assistant-history-v1";
  var aiEnabled = root.getAttribute("data-ai-enabled") === "1";
  var csrfToken = root.getAttribute("data-csrf-token") || "";
  var messagesEl = root.querySelector("[data-assistant-messages]");
  var emptyEl = root.querySelector("[data-assistant-empty]");
  var errorEl = root.querySelector("[data-assistant-error]");
  var form = root.querySelector("[data-assistant-form]");
  var input = root.querySelector("[data-assistant-input]");
  var submitBtn = root.querySelector("[data-assistant-submit]");
  var clearBtn = document.querySelector("[data-assistant-clear]");
  var chips = document.querySelectorAll("[data-assistant-chip]");

  var history = [];
  var sending = false;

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
    // **negrito**
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // Destaque sutil em valores monetários R$ 1.234,56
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

    if (emptyEl) emptyEl.hidden = history.length > 0;

    history.forEach(function (item) {
      var bubble = document.createElement("article");
      bubble.className = "assistant-bubble is-" + (item.role === "user" ? "user" : "bot");
      var roleEl = document.createElement("span");
      roleEl.className = "assistant-role";
      roleEl.textContent = item.role === "user" ? "Você" : "Assistente";
      var bodyEl = document.createElement("div");
      bodyEl.className = "assistant-bubble-body";
      if (item.role === "user") {
        bodyEl.textContent = item.content;
      } else {
        bodyEl.innerHTML = renderMarkdownSafe(item.content);
      }
      bubble.appendChild(roleEl);
      bubble.appendChild(bodyEl);
      messagesEl.appendChild(bubble);
    });
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function setBusy(isBusy) {
    sending = isBusy;
    if (input) input.disabled = !aiEnabled || isBusy;
    if (submitBtn) {
      submitBtn.disabled = !aiEnabled || isBusy;
      var label = submitBtn.querySelector("span");
      if (label) label.textContent = isBusy ? "Pensando..." : "Perguntar";
    }
    chips.forEach(function (chip) {
      chip.disabled = !aiEnabled || isBusy;
    });
  }

  function sendQuestion(text) {
    if (!aiEnabled || sending) return;
    var question = String(text || "").trim();
    if (!question) {
      showError("Digite uma pergunta antes de enviar.");
      return;
    }
    showError("");
    var priorHistory = history.slice(-6);
    history.push({ role: "user", content: question });
    saveHistory();
    renderMessages();
    if (input) input.value = "";
    setBusy(true);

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
        renderMessages();
      })
      .catch(function (err) {
        history.pop();
        saveHistory();
        renderMessages();
        showError(err && err.message ? err.message : "Erro ao consultar o assistente.");
      })
      .finally(function () {
        setBusy(false);
        if (input && aiEnabled) input.focus();
      });
  }

  history = loadHistory();
  renderMessages();

  if (input && window.URLSearchParams) {
    var presetQ = new URLSearchParams(window.location.search).get("q");
    if (presetQ && presetQ.trim()) {
      input.value = presetQ.trim().slice(0, 500);
      if (aiEnabled) input.focus();
    }
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      sendQuestion(input ? input.value : "");
    });
  }

  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      var q = chip.getAttribute("data-assistant-chip") || "";
      if (q) sendQuestion(q);
    });
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      history = [];
      saveHistory();
      showError("");
      renderMessages();
    });
  }
})();
