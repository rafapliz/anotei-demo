(function () {
  var root = document.querySelector("[data-terminal-root]");
  if (!root) return;

  var STORAGE_KEY = "anotei-radar-mercado-prefs-v1";
  var WALLET_KEY = "anotei-radar-mercado-wallet-v1";
  var defaultTicker = root.getAttribute("data-default-ticker") || "PETR4.SA";
  var csrfToken = root.getAttribute("data-csrf-token") || "";

  var tapeEl = root.querySelector("[data-terminal-tape]");
  var watchlistEl = root.querySelector("[data-terminal-watchlist]");
  var macroEl = root.querySelector("[data-terminal-macro]");
  var alertsEl = root.querySelector("[data-terminal-alerts]");
  var updatedEl = root.querySelector("[data-terminal-updated]");
  var refreshBtn = root.querySelector("[data-terminal-refresh]");
  var walletBtn = root.querySelector("[data-terminal-load-wallet]");
  var resetBtn = root.querySelector("[data-terminal-reset]");
  var saveStatusEl = root.querySelector("[data-terminal-save-status]");
  var sortSelect = root.querySelector("[data-terminal-sort]");
  var periodBtns = root.querySelectorAll("[data-period-btn]");
  var searchForm = root.querySelector("[data-terminal-search-form]");
  var searchInput = root.querySelector("[data-terminal-search-input]");
  var searchBtn = root.querySelector("[data-terminal-search-btn]");
  var searchError = root.querySelector("[data-terminal-search-error]");

  var assetCodeEl = root.querySelector("[data-asset-code]");
  var assetNameEl = root.querySelector("[data-asset-name]");
  var assetSourceEl = root.querySelector("[data-asset-source]");
  var assetPriceEl = root.querySelector("[data-asset-price]");
  var assetChangeEl = root.querySelector("[data-asset-change]");
  var assetMaxEl = root.querySelector("[data-asset-max]");
  var assetMinEl = root.querySelector("[data-asset-min]");
  var assetPeriodPctEl = root.querySelector("[data-asset-period-pct]");
  var assetMaxLabelEl = root.querySelector("[data-asset-max-label]");
  var assetMinLabelEl = root.querySelector("[data-asset-min-label]");
  var assetPeriodLabelEl = root.querySelector("[data-asset-period-label]");
  var assetDateEl = root.querySelector("[data-asset-date]");
  var chartCanvas = document.getElementById("terminal-main-chart");
  var chartEmpty = root.querySelector("[data-terminal-chart-empty]");

  var PERIOD_LABELS = { "1mo": "1M", "3mo": "3M", "6mo": "6M", "1y": "1A" };

  var state = {
    allAssets: [],
    selectedTicker: defaultTicker,
    period: "6mo",
    sortMode: "padrao",
    walletTickers: {},
    chart: null,
    loading: false,
  };

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function loadPrefs() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { added: [], removed: [] };
      var parsed = JSON.parse(raw);
      return {
        added: Array.isArray(parsed.added) ? parsed.added : [],
        removed: Array.isArray(parsed.removed) ? parsed.removed : [],
      };
    } catch (_err) {
      return { added: [], removed: [] };
    }
  }

  function savePrefs(prefs) {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          added: prefs.added.slice(0, 30),
          removed: prefs.removed.slice(0, 60),
        })
      );
    } catch (_err) {
      // Ignora indisponibilidade de localStorage.
    }
  }

  function loadWalletMap() {
    try {
      var raw = window.localStorage.getItem(WALLET_KEY);
      if (!raw) return {};
      var arr = JSON.parse(raw);
      var map = {};
      if (Array.isArray(arr)) arr.forEach(function (t) { map[t] = true; });
      return map;
    } catch (_err) {
      return {};
    }
  }

  function saveWalletMap(map) {
    try {
      window.localStorage.setItem(WALLET_KEY, JSON.stringify(Object.keys(map)));
    } catch (_err) {
      // Ignora indisponibilidade de localStorage.
    }
  }

  var saveFadeTimer = null;
  var saveHideTimer = null;

  function showSaveStatus(text, tone) {
    if (!saveStatusEl) return;
    if (saveFadeTimer) { window.clearTimeout(saveFadeTimer); saveFadeTimer = null; }
    if (saveHideTimer) { window.clearTimeout(saveHideTimer); saveHideTimer = null; }
    saveStatusEl.hidden = false;
    saveStatusEl.textContent = text;
    saveStatusEl.className = "terminal-save-status is-" + tone;
    if (tone === "saved" || tone === "error") {
      saveFadeTimer = window.setTimeout(function () {
        saveStatusEl.classList.add("is-fading");
      }, 1650);
      saveHideTimer = window.setTimeout(function () {
        saveStatusEl.hidden = true;
        saveStatusEl.classList.remove("is-fading");
      }, 2050);
    }
  }

  function currentVisibleTickers() {
    var prefs = loadPrefs();
    var removedSet = {};
    prefs.removed.forEach(function (t) { removedSet[t] = true; });
    var result = [];
    var seen = {};
    state.allAssets.forEach(function (item) {
      var t = item && item.ticker;
      if (!t || removedSet[t] || seen[t]) return;
      seen[t] = true;
      result.push(t);
    });
    prefs.added.forEach(function (t) {
      if (!t || removedSet[t] || seen[t]) return;
      seen[t] = true;
      result.push(t);
    });
    return result;
  }

  function persistWatchlistToServer(tickers, isReset) {
    showSaveStatus("Salvando...", "saving");
    var payload = isReset
      ? { reset: true, csrf_token: csrfToken }
      : { tickers: Array.isArray(tickers) ? tickers : currentVisibleTickers(), csrf_token: csrfToken };
    return window
      .fetch("/api/mercado/watchlist", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify(payload),
      })
      .then(function (resp) {
        if (!resp.ok) throw new Error("Falha ao salvar lista.");
        return resp.json().catch(function () { return {}; });
      })
      .then(function () {
        showSaveStatus("Salvo ✓", "saved");
      })
      .catch(function () {
        showSaveStatus("Erro ao salvar", "error");
      });
  }

  function applySavedServerWatchlist(data) {
    if (!data || !Array.isArray(data.tickers) || !data.customizada) return;
    var defaultList = Array.isArray(data.padrao) ? data.padrao : [];
    var defaultSet = {};
    defaultList.forEach(function (t) { defaultSet[t] = true; });
    var savedSet = {};
    data.tickers.forEach(function (t) { savedSet[t] = true; });
    var added = data.tickers.filter(function (t) { return !defaultSet[t]; });
    var removed = defaultList.filter(function (t) { return !savedSet[t]; });
    savePrefs({ added: added, removed: removed });
  }

  function loadInitialWatchlistAndMarket() {
    window
      .fetch("/api/mercado/watchlist", { credentials: "same-origin" })
      .then(function (resp) { return resp.ok ? resp.json() : null; })
      .then(function (data) {
        if (data && data.customizada) {
          applySavedServerWatchlist(data);
        }
      })
      .catch(function () {
        // Mantém fallback localStorage em caso de erro de rede.
      })
      .finally(function () {
        fetchMarketData(false);
      });
  }

  state.walletTickers = loadWalletMap();

  function normalizeBaseTicker(symbol) {
    var clean = String(symbol || "").trim().toUpperCase();
    if (!clean) return "";
    if (clean.slice(-3) === ".SA") clean = clean.slice(0, -3);
    ["-USDT", "-BRL", "-USD"].forEach(function (sfx) {
      if (clean.slice(-sfx.length) === sfx) clean = clean.slice(0, -sfx.length);
    });
    return clean;
  }

  function isInWallet(ticker) {
    var base = normalizeBaseTicker(ticker);
    return Boolean(state.walletTickers[ticker] || (base && state.walletTickers[base]));
  }

  function formatNumber(val, decimals) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return "—";
    return Number(val).toLocaleString("pt-BR", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function formatPrice(val, currency) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return "—";
    if (currency === "PTS") return formatNumber(val, 0) + " pts";
    if (currency === "USD") return "US$ " + formatNumber(val, 2);
    return "R$ " + formatNumber(val, 2);
  }

  function formatPct(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return "—";
    var num = Number(val);
    return (num > 0 ? "+" : "") + formatNumber(num, 2) + "%";
  }

  function changeTone(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return "is-flat";
    if (Number(val) > 0) return "is-up";
    if (Number(val) < 0) return "is-down";
    return "is-flat";
  }

  function getDisplayedWatchlist() {
    var prefs = loadPrefs();
    var removedSet = {};
    prefs.removed.forEach(function (t) { removedSet[t] = true; });
    var visible = state.allAssets.filter(function (item) { return !removedSet[item.ticker]; });
    if (state.sortMode === "altas") {
      visible = visible.slice().sort(function (a, b) {
        var va = a.disponivel && a.variacao_pct !== null ? Number(a.variacao_pct) : -99999;
        var vb = b.disponivel && b.variacao_pct !== null ? Number(b.variacao_pct) : -99999;
        return vb - va;
      });
    } else if (state.sortMode === "quedas") {
      visible = visible.slice().sort(function (a, b) {
        var va = a.disponivel && a.variacao_pct !== null ? Number(a.variacao_pct) : 99999;
        var vb = b.disponivel && b.variacao_pct !== null ? Number(b.variacao_pct) : 99999;
        return va - vb;
      });
    }
    return visible;
  }

  function buildSparklineSvg(values, toneClass) {
    if (!Array.isArray(values) || values.length < 2) {
      return '<span class="terminal-spark-empty">—</span>';
    }
    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    var range = max - min || 1;
    var w = 56;
    var h = 22;
    var pad = 2;
    var pts = values.map(function (v, idx) {
      var x = pad + (idx / (values.length - 1)) * (w - pad * 2);
      var y = h - pad - ((v - min) / range) * (h - pad * 2);
      return x.toFixed(1) + "," + y.toFixed(1);
    });
    return (
      '<svg class="terminal-spark ' + toneClass + '" viewBox="0 0 ' + w + " " + h + '" aria-hidden="true">' +
      '<polyline fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" points="' +
      pts.join(" ") + '"/></svg>'
    );
  }

  function renderTape(items) {
    if (!tapeEl) return;
    if (!Array.isArray(items) || !items.length) {
      tapeEl.innerHTML = '<div class="terminal-tape-loading">Índices indisponíveis no momento.</div>';
      return;
    }
    tapeEl.innerHTML = items
      .map(function (item) {
        var tone = changeTone(item.variacao_pct);
        var priceText = item.disponivel
          ? item.ticker === "USDBRL=X"
            ? "R$ " + formatNumber(item.preco, 4)
            : formatPrice(item.preco, item.moeda)
          : "Indisponível";
        var subText = item.disponivel
          ? escapeHtml(item.fonte) + " · " + escapeHtml(item.data_referencia || "—")
          : escapeHtml(item.erro || "Indisponível");
        return (
          '<article class="terminal-tape-item">' +
          '<div class="terminal-tape-top">' +
          '<span class="terminal-tape-code">' + escapeHtml(item.codigo) + "</span>" +
          '<span class="terminal-delta ' + tone + '">' + escapeHtml(item.disponivel ? formatPct(item.variacao_pct) : "—") + "</span>" +
          "</div>" +
          '<strong class="terminal-tape-price">' + escapeHtml(priceText) + "</strong>" +
          '<small class="terminal-tape-meta">' + subText + "</small>" +
          "</article>"
        );
      })
      .join("");
  }

  function renderWatchlist() {
    if (!watchlistEl) return;
    var items = getDisplayedWatchlist();
    if (!items.length) {
      watchlistEl.innerHTML = '<p class="terminal-empty-note">Nenhum ativo na lista. Use a busca ou clique em "Restaurar padrão".</p>';
      return;
    }
    watchlistEl.innerHTML = items
      .map(function (item) {
        var active = item.ticker === state.selectedTicker;
        var tone = changeTone(item.variacao_pct);
        var priceText = item.disponivel ? formatPrice(item.preco, item.moeda) : "Indisponível";
        var ownedBadge = isInWallet(item.ticker)
          ? '<span class="terminal-owned-badge">Na carteira</span>'
          : "";
        var logoInitial = escapeHtml(item.logo_inicial || String(item.codigo || "A").slice(0, 2).toUpperCase());
        var logoHtml = item.logo_url
          ? '<span class="asset-logo-badge is-sm" aria-hidden="true">' +
            '<img src="' + escapeHtml(item.logo_url) + '" alt="" loading="lazy" data-watch-logo>' +
            '<span class="bank-logo-fallback" hidden>' + logoInitial + "</span>" +
            "</span>"
          : '<span class="asset-logo-badge is-sm" aria-hidden="true">' +
            '<span class="bank-logo-fallback">' + logoInitial + "</span>" +
            "</span>";
        return (
          '<div class="terminal-watch-wrap' + (active ? " is-active" : "") + '">' +
          '<button type="button" role="option" aria-selected="' + (active ? "true" : "false") +
          '" class="terminal-watch-row" data-watch-ticker="' + escapeHtml(item.ticker) + '">' +
          logoHtml +
          '<span class="terminal-watch-id">' +
          "<strong><span>" + escapeHtml(item.codigo) + "</span>" + ownedBadge + "</strong>" +
          "<small>" + escapeHtml(item.nome) + "</small>" +
          "</span>" +
          '<span class="terminal-watch-spark">' + buildSparklineSvg(item.sparkline, tone) + "</span>" +
          '<span class="terminal-watch-quote">' +
          "<strong>" + escapeHtml(priceText) + "</strong>" +
          '<small class="terminal-delta ' + tone + '">' + escapeHtml(item.disponivel ? formatPct(item.variacao_pct) : "—") + "</small>" +
          "</span>" +
          "</button>" +
          '<button type="button" class="terminal-watch-remove" data-remove-ticker="' + escapeHtml(item.ticker) +
          '" aria-label="Remover ' + escapeHtml(item.codigo) + '" title="Remover da lista">×</button>' +
          "</div>"
        );
      })
      .join("");

    watchlistEl.querySelectorAll("[data-watch-ticker]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        selectTicker(btn.getAttribute("data-watch-ticker"));
      });
    });
    watchlistEl.querySelectorAll("[data-remove-ticker]").forEach(function (btn) {
      btn.addEventListener("click", function (event) {
        event.stopPropagation();
        removeTicker(btn.getAttribute("data-remove-ticker"));
      });
    });
    watchlistEl.querySelectorAll("[data-watch-logo]").forEach(function (img) {
      var showFallback = function () {
        img.hidden = true;
        var fb = img.parentElement && img.parentElement.querySelector(".bank-logo-fallback");
        if (fb) fb.hidden = false;
      };
      if (img.complete && img.naturalWidth === 0) {
        showFallback();
      } else {
        img.addEventListener("error", showFallback, { once: true });
      }
    });
  }

  function updatePeriodButtons() {
    periodBtns.forEach(function (btn) {
      var p = btn.getAttribute("data-period-btn");
      btn.classList.toggle("is-active", p === state.period);
    });
    var label = PERIOD_LABELS[state.period] || "6M";
    if (assetMaxLabelEl) assetMaxLabelEl.textContent = "Máxima (" + label + ")";
    if (assetMinLabelEl) assetMinLabelEl.textContent = "Mínima (" + label + ")";
    if (assetPeriodLabelEl) assetPeriodLabelEl.textContent = "Variação (" + label + ")";
  }

  function renderMainChart(asset) {
    if (!assetCodeEl) return;
    updatePeriodButtons();
    if (!asset || !asset.disponivel) {
      assetCodeEl.textContent = asset ? asset.codigo : "—";
      assetNameEl.textContent = asset ? asset.nome + " · " + (asset.erro || "Indisponível no momento") : "Sem ativo selecionado";
      assetSourceEl.textContent = asset ? asset.fonte : "Yahoo Finance";
      assetPriceEl.textContent = "—";
      assetChangeEl.textContent = "—";
      assetChangeEl.className = "terminal-asset-change is-flat";
      assetMaxEl.textContent = "—";
      assetMinEl.textContent = "—";
      assetPeriodPctEl.textContent = "—";
      assetDateEl.textContent = "—";
      if (state.chart) {
        state.chart.destroy();
        state.chart = null;
      }
      if (chartEmpty) {
        chartEmpty.hidden = false;
        chartEmpty.textContent = (asset && asset.erro) || "Indisponível no momento.";
      }
      return;
    }

    var tone = changeTone(asset.variacao_pct);
    var pMax = asset.max_periodo !== undefined && asset.max_periodo !== null ? asset.max_periodo : asset.max_6m;
    var pMin = asset.min_periodo !== undefined && asset.min_periodo !== null ? asset.min_periodo : asset.min_6m;
    var pPct = asset.variacao_periodo_pct !== undefined && asset.variacao_periodo_pct !== null ? asset.variacao_periodo_pct : asset.variacao_6m_pct;

    assetCodeEl.textContent = asset.codigo;
    assetNameEl.textContent = asset.nome + " (" + asset.ticker + ")";
    assetSourceEl.textContent = asset.fonte + " · " + (asset.data_referencia || "—");
    assetPriceEl.textContent = formatPrice(asset.preco, asset.moeda);
    assetChangeEl.textContent = formatPct(asset.variacao_pct) + " no dia";
    assetChangeEl.className = "terminal-asset-change " + tone;
    assetMaxEl.textContent = formatPrice(pMax, asset.moeda);
    assetMinEl.textContent = formatPrice(pMin, asset.moeda);
    assetPeriodPctEl.textContent = formatPct(pPct);
    assetPeriodPctEl.className = changeTone(pPct);
    assetDateEl.textContent = asset.data_referencia || "—";

    var hist = Array.isArray(asset.historico) ? asset.historico : [];
    if (!hist.length || typeof window.Chart === "undefined" || !chartCanvas) {
      if (chartEmpty) {
        chartEmpty.hidden = false;
        chartEmpty.textContent = "Histórico indisponível no momento.";
      }
      return;
    }
    if (chartEmpty) chartEmpty.hidden = true;

    var labels = hist.map(function (pt) {
      var parts = String(pt.data || "").split("-");
      return parts.length === 3 ? parts[2] + "/" + parts[1] : pt.data;
    });
    var dataValues = hist.map(function (pt) { return pt.valor; });
    var isDark = document.documentElement.getAttribute("data-theme") === "dark";
    var positive = Number(pPct || 0) >= 0;
    var strokeColor = positive ? (isDark ? "#4ade80" : "#15803d") : (isDark ? "#f87171" : "#b91c1c");
    var fillColor = positive ? "rgba(21, 128, 61, 0.14)" : "rgba(185, 28, 28, 0.14)";
    var gridColor = isDark ? "rgba(148, 163, 184, 0.16)" : "rgba(20, 32, 51, 0.08)";
    var tickColor = isDark ? "#94a3b8" : "#5c6a80";

    if (state.chart) state.chart.destroy();
    state.chart = new window.Chart(chartCanvas.getContext("2d"), {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label: asset.codigo,
            data: dataValues,
            borderColor: strokeColor,
            backgroundColor: fillColor,
            fill: true,
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.18,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return asset.codigo + ": " + formatPrice(ctx.parsed.y, asset.moeda);
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: tickColor, maxTicksLimit: 8, font: { size: 11 } },
          },
          y: {
            position: "right",
            grid: { color: gridColor },
            ticks: {
              color: tickColor,
              font: { size: 11 },
              callback: function (v) { return formatNumber(v, asset.moeda === "PTS" ? 0 : 2); },
            },
          },
        },
      },
    });
  }

  function renderMacro(macro) {
    if (!macroEl || !macro) return;
    function macroCard(title, valueHtml, source, refDate, error) {
      return (
        '<article class="terminal-macro-card">' +
        '<div class="terminal-macro-top"><span>' + escapeHtml(title) + "</span>" +
        '<small class="terminal-macro-ref">' + escapeHtml(refDate || "—") + "</small></div>" +
        (error && valueHtml === "—"
          ? '<strong class="terminal-macro-err">' + escapeHtml(error) + "</strong>"
          : '<strong class="terminal-macro-val">' + valueHtml + "</strong>") +
        '<small class="terminal-macro-src">' + escapeHtml(source || "") + "</small>" +
        "</article>"
      );
    }

    var selic = macro.selic || {};
    var ipca = macro.ipca || {};
    var ptax = macro.ptax || {};
    var focus = macro.focus || {};

    var ipcaHtml = ipca.disponivel
      ? escapeHtml(
          (ipca.acumulado_12m !== null && ipca.acumulado_12m !== undefined
            ? formatNumber(ipca.acumulado_12m, 2) + "% 12m"
            : "—") +
            (ipca.mensal !== null && ipca.mensal !== undefined
              ? " · " + formatNumber(ipca.mensal, 2) + "% mês"
              : "")
        )
      : "—";

    var focusHtml = "";
    if (focus.disponivel && Array.isArray(focus.itens) && focus.itens.length) {
      var rowsHtml = focus.itens
        .map(function (row) {
          var formatted =
            row.mediana === null || row.mediana === undefined
              ? "—"
              : row.unidade === "R$"
                ? "R$ " + formatNumber(row.mediana, 2)
                : formatNumber(row.mediana, 2) + "%";
          return (
            "<tr>" +
            '<td data-label="Indicador">' + escapeHtml(row.indicador) + "</td>" +
            '<td class="amount-cell" data-label="Mediana">' + escapeHtml(formatted) + "</td>" +
            "</tr>"
          );
        })
        .join("");
      focusHtml =
        '<article class="terminal-macro-card terminal-focus-card">' +
        '<div class="terminal-macro-top"><span>Boletim Focus ' + escapeHtml(focus.ano_alvo) + "</span>" +
        '<small class="terminal-macro-ref">' + escapeHtml(focus.data_referencia || "—") + "</small></div>" +
        '<table class="terminal-focus-table"><thead><tr><th>Indicador</th><th class="amount-cell">Mediana</th></tr></thead><tbody>' +
        rowsHtml +
        "</tbody></table>" +
        '<small class="terminal-macro-src">' + escapeHtml(focus.fonte || "BCB Boletim Focus") + "</small>" +
        "</article>";
    } else {
      focusHtml = macroCard(
        "Boletim Focus " + (focus.ano_alvo || ""),
        "—",
        focus.fonte || "BCB Boletim Focus",
        focus.data_referencia,
        focus.erro || "Indisponível no momento"
      );
    }

    macroEl.innerHTML =
      macroCard("Selic (meta)", selic.disponivel ? escapeHtml(formatNumber(selic.valor, 2) + "% a.a.") : "—", selic.fonte, selic.data_referencia, selic.erro) +
      macroCard("IPCA", ipcaHtml, ipca.fonte, ipca.data_referencia, ipca.erro) +
      macroCard("Dólar PTAX (venda)", ptax.disponivel ? escapeHtml("R$ " + formatNumber(ptax.valor, 4)) : "—", ptax.fonte, ptax.data_referencia, ptax.erro) +
      focusHtml;
  }

  function loadAssetPeriod(ticker, period) {
    if (!ticker) return;
    window
      .fetch("/api/mercado/ativo/" + encodeURIComponent(ticker) + "?periodo=" + encodeURIComponent(period), {
        credentials: "same-origin",
      })
      .then(function (resp) { return resp.ok ? resp.json() : null; })
      .then(function (asset) {
        if (!asset) return;
        for (var i = 0; i < state.allAssets.length; i++) {
          if (state.allAssets[i].ticker === asset.ticker) {
            state.allAssets[i] = asset;
            break;
          }
        }
        if (state.selectedTicker === asset.ticker && state.period === period) {
          renderMainChart(asset);
        }
      })
      .catch(function () {
        // Mantém exibição atual em caso de erro de rede.
      });
  }

  function selectTicker(ticker, options) {
    if (!ticker) return;
    var items = getDisplayedWatchlist();
    var found = items.find(function (item) { return item.ticker === ticker; });
    if (!found) return;
    state.selectedTicker = ticker;
    renderWatchlist();
    if (state.period !== (found.periodo || "6mo")) {
      loadAssetPeriod(ticker, state.period);
    } else {
      renderMainChart(found);
    }
    if (options && options.scrollIntoView && watchlistEl) {
      var btn = watchlistEl.querySelector('[data-watch-ticker="' + ticker.replace(/"/g, "") + '"]');
      if (btn && btn.scrollIntoView) btn.scrollIntoView({ block: "nearest" });
    }
  }

  function removeTicker(ticker) {
    if (!ticker) return;
    var prefs = loadPrefs();
    if (prefs.removed.indexOf(ticker) === -1) prefs.removed.push(ticker);
    prefs.added = prefs.added.filter(function (t) { return t !== ticker; });
    savePrefs(prefs);

    var remaining = getDisplayedWatchlist();
    if (state.selectedTicker === ticker) {
      state.selectedTicker = remaining.length ? remaining[0].ticker : "";
    }
    renderWatchlist();
    renderMainChart(remaining.find(function (it) { return it.ticker === state.selectedTicker; }) || null);
    persistWatchlistToServer(currentVisibleTickers(), false);
  }

  function fetchMarketData(forceRefresh) {
    if (state.loading) return;
    state.loading = true;
    if (refreshBtn) {
      refreshBtn.disabled = true;
      var span = refreshBtn.querySelector("span");
      if (span) span.textContent = "Atualizando...";
    }
    var prefs = loadPrefs();
    var params = [];
    if (forceRefresh) params.push("refresh=1");
    if (prefs.added.length) params.push("extras=" + encodeURIComponent(prefs.added.join(",")));
    var url = "/api/mercado/dados" + (params.length ? "?" + params.join("&") : "");

    window
      .fetch(url, { credentials: "same-origin" })
      .then(function (resp) {
        if (!resp.ok) throw new Error("Não foi possível carregar dados de mercado.");
        return resp.json();
      })
      .then(function (data) {
        renderTape(data.tape || []);
        state.allAssets = Array.isArray(data.watchlist) ? data.watchlist : [];
        var visible = getDisplayedWatchlist();
        if (!visible.some(function (it) { return it.ticker === state.selectedTicker; })) {
          state.selectedTicker = visible.length ? visible[0].ticker : (data.selecionado || "");
        }
        renderWatchlist();
        var currentAsset = visible.find(function (it) { return it.ticker === state.selectedTicker; }) || null;
        if (currentAsset && state.period !== (currentAsset.periodo || "6mo")) {
          loadAssetPeriod(currentAsset.ticker, state.period);
        } else {
          renderMainChart(currentAsset);
        }
        renderMacro(data.macro || {});

        if (updatedEl) {
          var parts = [];
          if (data.atualizado_cotacoes) parts.push("Cotações: " + data.atualizado_cotacoes);
          if (data.atualizado_macro) parts.push("BCB: " + data.atualizado_macro);
          updatedEl.textContent = parts.length ? "Atualizado — " + parts.join(" · ") : "Sem dados em cache";
        }
        if (alertsEl) {
          var warns = Array.isArray(data.avisos) ? data.avisos : [];
          alertsEl.hidden = !warns.length;
          alertsEl.textContent = warns.join(" · ");
        }
      })
      .catch(function (err) {
        if (alertsEl) {
          alertsEl.hidden = false;
          alertsEl.textContent = (err && err.message) || "Erro ao consultar fontes de mercado.";
        }
      })
      .finally(function () {
        state.loading = false;
        if (refreshBtn) {
          refreshBtn.disabled = false;
          var span = refreshBtn.querySelector("span");
          if (span) span.textContent = "Atualizar";
        }
      });
  }

  if (refreshBtn) refreshBtn.addEventListener("click", function () { fetchMarketData(true); });

  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      savePrefs({ added: [], removed: [] });
      state.sortMode = "padrao";
      if (sortSelect) sortSelect.value = "padrao";
      persistWatchlistToServer([], true);
      fetchMarketData(false);
    });
  }

  if (sortSelect) {
    sortSelect.addEventListener("change", function () {
      state.sortMode = sortSelect.value || "padrao";
      renderWatchlist();
    });
  }

  periodBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var p = btn.getAttribute("data-period-btn");
      if (!p || p === state.period) return;
      state.period = p;
      updatePeriodButtons();
      if (state.selectedTicker) loadAssetPeriod(state.selectedTicker, p);
    });
  });

  if (walletBtn) {
    walletBtn.addEventListener("click", function () {
      walletBtn.disabled = true;
      var oldLabel = walletBtn.textContent;
      walletBtn.textContent = "Carregando carteira...";
      window
        .fetch("/api/mercado/carteira", { credentials: "same-origin" })
        .then(function (resp) {
          return resp.json().catch(function () { return {}; }).then(function (data) {
            if (!resp.ok) throw new Error(data.detail || "Não foi possível carregar sua carteira.");
            return data;
          });
        })
        .then(function (data) {
          var prefs = loadPrefs();
          var tickers = Array.isArray(data.tickers) ? data.tickers : [];
          var baseTickers = Array.isArray(data.base_tickers) ? data.base_tickers : [];
          var ativos = Array.isArray(data.ativos) ? data.ativos : [];
          var existingBases = {};
          state.allAssets.forEach(function (it) {
            existingBases[normalizeBaseTicker(it.ticker)] = true;
          });
          tickers.forEach(function (t) {
            var base = normalizeBaseTicker(t);
            state.walletTickers[t] = true;
            if (base) state.walletTickers[base] = true;
            if (existingBases[base]) {
              // Evita duplicar ativo com o mesmo código base (ex.: BTC-USD já cobre BTC-BRL)
              return;
            }
            existingBases[base] = true;
            prefs.removed = prefs.removed.filter(function (r) { return normalizeBaseTicker(r) !== base; });
            if (prefs.added.indexOf(t) === -1) prefs.added.push(t);
          });
          baseTickers.forEach(function (b) {
            if (b) state.walletTickers[b] = true;
          });
          saveWalletMap(state.walletTickers);
          savePrefs(prefs);
          ativos.forEach(function (asset) {
            var assetBase = normalizeBaseTicker(asset.ticker);
            if (!state.allAssets.some(function (it) { return it.ticker === asset.ticker || (assetBase && normalizeBaseTicker(it.ticker) === assetBase); })) {
              state.allAssets.push(asset);
            }
          });
          renderWatchlist();
          if (tickers.length) {
            persistWatchlistToServer(currentVisibleTickers(), false);
          }
          if (alertsEl && !tickers.length) {
            alertsEl.hidden = false;
            alertsEl.textContent = "Nenhum ativo de Bolsa encontrado na sua carteira.";
          }
        })
        .catch(function (err) {
          if (alertsEl) {
            alertsEl.hidden = false;
            alertsEl.textContent = (err && err.message) || "Erro ao carregar carteira.";
          }
        })
        .finally(function () {
          walletBtn.disabled = false;
          walletBtn.textContent = oldLabel;
        });
    });
  }

  if (searchForm) {
    searchForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var q = searchInput ? searchInput.value.trim() : "";
      if (!q) return;
      if (searchError) {
        searchError.hidden = true;
        searchError.textContent = "";
      }
      if (searchBtn) searchBtn.disabled = true;
      window
        .fetch("/api/mercado/buscar?q=" + encodeURIComponent(q), { credentials: "same-origin" })
        .then(function (resp) {
          return resp.json().catch(function () { return {}; }).then(function (data) {
            if (!resp.ok) throw new Error(data.detail || "Ticker não encontrado.");
            return data;
          });
        })
        .then(function (asset) {
          var prefs = loadPrefs();
          prefs.removed = prefs.removed.filter(function (r) { return r !== asset.ticker; });
          if (prefs.added.indexOf(asset.ticker) === -1) prefs.added.push(asset.ticker);
          savePrefs(prefs);
          if (!state.allAssets.some(function (item) { return item.ticker === asset.ticker; })) {
            state.allAssets.push(asset);
          }
          if (searchInput) searchInput.value = "";
          selectTicker(asset.ticker, { scrollIntoView: true });
          persistWatchlistToServer(currentVisibleTickers(), false);
        })
        .catch(function (err) {
          if (searchError) {
            searchError.hidden = false;
            searchError.textContent = (err && err.message) || "Não foi possível buscar este ticker.";
          }
        })
        .finally(function () {
          if (searchBtn) searchBtn.disabled = false;
        });
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    var activeTag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
    if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
    var visible = getDisplayedWatchlist();
    if (!visible.length) return;
    event.preventDefault();
    var idx = visible.findIndex(function (item) { return item.ticker === state.selectedTicker; });
    if (idx === -1) idx = 0;
    var nextIdx = event.key === "ArrowDown"
      ? (idx + 1) % visible.length
      : (idx - 1 + visible.length) % visible.length;
    selectTicker(visible[nextIdx].ticker, { scrollIntoView: true });
  });

  var themeObserver = new MutationObserver(function () {
    var currentAsset = getDisplayedWatchlist().find(function (it) { return it.ticker === state.selectedTicker; });
    if (currentAsset) renderMainChart(currentAsset);
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  loadInitialWatchlistAndMarket();
})();
