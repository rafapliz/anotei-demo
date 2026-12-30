(function () {
  var root = document.querySelector("[data-fii-root]");
  if (!root) return;

  var dataEl = document.getElementById("fii-analysis-data");
  var initialData = { itens: [], resumo: {}, tipos: [], segmentos: [], avisos: [] };
  if (dataEl && dataEl.textContent) {
    try {
      initialData = JSON.parse(dataEl.textContent);
    } catch (_err) {
      initialData = { itens: [], resumo: {}, tipos: [], segmentos: [], avisos: [] };
    }
  }
  if (window.__SHOWCASE_FII_DATA__ && Array.isArray(window.__SHOWCASE_FII_DATA__.itens)) {
    initialData = window.__SHOWCASE_FII_DATA__;
  }

  var MONTH_LABELS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
  var DOUGHNUT_COLORS = ["#3b5bfd", "#0f766e", "#b45309", "#6d56f5", "#0891b2", "#be123c", "#64748b"];

  var state = {
    data: initialData,
    scope: "todos",
    search: "",
    tipo: "",
    segmento: "",
    seals: {},
    minPvp: "",
    maxPvp: "",
    minDy: "",
    maxDy: "",
    maxVac: "",
    minPlMi: "",
    minLiqMil: "",
    sortBy: "default",
    sortDir: "desc",
    divChart: null,
    segChart: null,
  };

  var carteiraId = root.getAttribute("data-carteira-id") || "";
  var tbody = root.querySelector("[data-fii-tbody]");
  var resultCountEl = root.querySelector("[data-fii-result-count]");
  var alertsEl = root.querySelector("[data-fii-alerts]");
  var updatedEl = root.querySelector("[data-fii-updated]");
  var refreshBtn = root.querySelector("[data-fii-refresh]");
  var clearBtn = root.querySelector("[data-fii-clear]");
  var presetBtn = root.querySelector("[data-fii-preset]");
  var searchInput = root.querySelector("[data-fii-search]");
  var typeSelect = root.querySelector("[data-fii-type]");
  var segSelect = root.querySelector("[data-fii-segment]");
  var scopeBtns = root.querySelectorAll("[data-fii-scope]");
  var sealBtns = root.querySelectorAll("[data-fii-seal-filter]");
  var sortBtns = root.querySelectorAll("[data-fii-sort]");

  var minPvpInput = root.querySelector('[data-fii-min="p_vp"]');
  var maxPvpInput = root.querySelector('[data-fii-max="p_vp"]');
  var minDyInput = root.querySelector('[data-fii-min="dy_12m"]');
  var maxDyInput = root.querySelector('[data-fii-max="dy_12m"]');
  var maxVacInput = root.querySelector('[data-fii-max="vacancia"]');
  var minPlInput = root.querySelector('[data-fii-min="pl_mi"]');
  var minLiqInput = root.querySelector('[data-fii-min="liq_mil"]');

  var modalBackdrop = root.querySelector("[data-fii-modal-backdrop]");
  var modalTicker = root.querySelector("[data-fii-modal-ticker]");
  var modalSeal = root.querySelector("[data-fii-modal-seal]");
  var modalName = root.querySelector("[data-fii-modal-name]");
  var modalLogo = root.querySelector("[data-fii-modal-logo]");
  var modalBody = root.querySelector("[data-fii-modal-body]");
  var modalAiLink = root.querySelector("[data-fii-modal-ai]");
  var modalCloseBtns = root.querySelectorAll("[data-fii-modal-close]");

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtNum(val, decimals) {
    if (val == null || isNaN(Number(val))) return "—";
    return Number(val).toLocaleString("pt-BR", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function fmtMoney(val, decimals) {
    if (val == null || isNaN(Number(val))) return "—";
    return "R$ " + fmtNum(val, decimals == null ? 2 : decimals);
  }

  function fmtCompactPl(val) {
    if (val == null || isNaN(Number(val))) return "—";
    var n = Number(val);
    if (n >= 1e9) return "R$ " + fmtNum(n / 1e9, 2) + " bi";
    if (n >= 1e6) return "R$ " + fmtNum(n / 1e6, 0) + " mi";
    return "R$ " + fmtNum(n, 0);
  }

  function fmtCompactLiq(val) {
    if (val == null || isNaN(Number(val))) return "—";
    var n = Number(val);
    if (n >= 1e6) return "R$ " + fmtNum(n / 1e6, 2) + " mi";
    if (n >= 1e3) return "R$ " + fmtNum(n / 1e3, 0) + " mil";
    return "R$ " + fmtNum(n, 0);
  }

  function fmtInt(val) {
    if (val == null || isNaN(Number(val))) return "—";
    return Math.round(Number(val)).toLocaleString("pt-BR");
  }

  function fmtBrDate(iso) {
    if (!iso) return "—";
    var m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso);
    return m[3] + "/" + m[2] + "/" + m[1];
  }

  function parseOptionalNum(str) {
    var clean = String(str || "").trim().replace(",", ".");
    if (!clean) return null;
    var n = Number(clean);
    return isFinite(n) ? n : null;
  }

  function buildLogoHtml(item, extraClass) {
    var cls = "fii-logo-wrap" + (extraClass ? " " + extraClass : "");
    var initial = esc(item.logo_inicial || (item.ticker || "FI").slice(0, 2));
    if (item.logo_url) {
      return (
        '<span class="' + cls + '" aria-hidden="true">' +
        '<img src="' + esc(item.logo_url) + '" alt="" loading="lazy" ' +
        'onerror="this.parentNode.textContent=\'' + initial + '\';">' +
        "</span>"
      );
    }
    return '<span class="' + cls + '" aria-hidden="true">' + initial + "</span>";
  }

  function destroyModalCharts() {
    if (state.divChart) {
      state.divChart.destroy();
      state.divChart = null;
    }
    if (state.segChart) {
      state.segChart.destroy();
      state.segChart = null;
    }
  }

  function updateKpis() {
    var items = state.data.itens || [];
    var kTotal = root.querySelector("[data-fii-kpi-total]");
    var kWallet = root.querySelector("[data-fii-kpi-wallet]");
    var kOport = root.querySelector("[data-fii-kpi-oportunidade]");
    var kViavel = root.querySelector("[data-fii-kpi-viavel]");
    var sAll = root.querySelector("[data-fii-scope-all-count]");
    var sWallet = root.querySelector("[data-fii-scope-wallet-count]");

    var walletCount = items.filter(function (x) { return x.na_carteira; }).length;
    var oportCount = items.filter(function (x) { return x.selo === "oportunidade"; }).length;
    var viavelCount = items.filter(function (x) { return x.selo === "viavel"; }).length;

    if (kTotal) kTotal.textContent = String(items.length);
    if (kWallet) kWallet.textContent = String(walletCount);
    if (kOport) kOport.textContent = String(oportCount);
    if (kViavel) kViavel.textContent = String(viavelCount);
    if (sAll) sAll.textContent = String(items.length);
    if (sWallet) sWallet.textContent = String(walletCount);
  }

  function getFilteredItems() {
    var items = (state.data.itens || []).slice();
    var q = state.search.trim().toLowerCase();
    var activeSeals = Object.keys(state.seals).filter(function (k) { return state.seals[k]; });
    var minPvp = parseOptionalNum(state.minPvp);
    var maxPvp = parseOptionalNum(state.maxPvp);
    var minDy = parseOptionalNum(state.minDy);
    var maxDy = parseOptionalNum(state.maxDy);
    var maxVac = parseOptionalNum(state.maxVac);
    var minPlMi = parseOptionalNum(state.minPlMi);
    var minLiqMil = parseOptionalNum(state.minLiqMil);

    var filtered = items.filter(function (item) {
      if (state.scope === "carteira" && !item.na_carteira) return false;
      if (state.tipo && item.tipo !== state.tipo) return false;
      if (state.segmento && item.segmento !== state.segmento) return false;
      if (activeSeals.length && activeSeals.indexOf(item.selo) === -1) return false;
      if (q) {
        var hay = ((item.ticker || "") + " " + (item.nome || "") + " " + (item.segmento || "") + " " + (item.tipo || "")).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      if (minPvp != null && (item.p_vp == null || Number(item.p_vp) < minPvp)) return false;
      if (maxPvp != null && (item.p_vp == null || Number(item.p_vp) > maxPvp)) return false;
      if (minDy != null && (item.dy_12m == null || Number(item.dy_12m) < minDy)) return false;
      if (maxDy != null && (item.dy_12m == null || Number(item.dy_12m) > maxDy)) return false;
      if (maxVac != null && item.vacancia != null && Number(item.vacancia) > maxVac) return false;
      // PL em R$ milhões (ex.: 500 = R$ 500.000.000); só filtra se preenchido
      if (minPlMi != null && (item.patrimonio_liquido == null || Number(item.patrimonio_liquido) / 1e6 < minPlMi)) return false;
      // Liquidez em R$ mil/dia (ex.: 500 = R$ 500.000); só filtra se preenchido
      if (minLiqMil != null && (item.liquidez_diaria == null || Number(item.liquidez_diaria) / 1e3 < minLiqMil)) return false;
      return true;
    });

    filtered.sort(function (a, b) {
      if (state.sortBy === "default") {
        if (Boolean(a.na_carteira) !== Boolean(b.na_carteira)) {
          return a.na_carteira ? -1 : 1;
        }
        var sa = a.score == null ? -1 : Number(a.score);
        var sb = b.score == null ? -1 : Number(b.score);
        return sb - sa;
      }
      var dir = state.sortDir === "asc" ? 1 : -1;
      var key = state.sortBy;
      if (key === "ticker" || key === "segmento") {
        return String(a[key] || "").localeCompare(String(b[key] || ""), "pt-BR") * dir;
      }
      var va = a[key];
      var vb = b[key];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (Number(va) - Number(vb)) * dir;
    });

    return filtered;
  }

  function renderTable() {
    if (!tbody) return;
    var rows = getFilteredItems();
    if (resultCountEl) {
      resultCountEl.textContent = rows.length + (rows.length === 1 ? " FII" : " FIIs");
    }

    sortBtns.forEach(function (btn) {
      var k = btn.getAttribute("data-fii-sort");
      btn.classList.toggle("is-sorted", k === state.sortBy);
      btn.setAttribute("data-dir", k === state.sortBy ? state.sortDir : "");
    });

    if (!rows.length) {
      tbody.innerHTML =
        '<tr><td data-label="Resultado" colspan="10" class="fii-empty-cell">' +
        "Nenhum FII encontrado com os filtros atuais. Clique em &ldquo;Limpar filtros&rdquo; para ver todos." +
        "</td></tr>";
      return;
    }

    tbody.innerHTML = rows.map(function (item) {
      var walletHtml;
      if (item.na_carteira) {
        var pmDiff = item.pm_diff_pct != null
          ? " (" + (item.pm_diff_pct > 0 ? "+" : "") + fmtNum(item.pm_diff_pct, 1) + "%)"
          : "";
        walletHtml =
          '<div class="fii-wallet-cell">' +
          '<span class="fii-signal-pill fii-pill-' + esc(item.sinal_tone || "green") + '">' +
          esc(item.sinal_label || "Manter") +
          "</span>" +
          '<span class="fii-name-sub">Peso ' + fmtNum(item.peso_pct, 1) + "% · PM " + fmtMoney(item.preco_medio) + pmDiff + "</span>" +
          "</div>";
      } else {
        walletHtml = '<span class="fii-muted">Fora da carteira</span>';
      }

      return (
        '<tr class="fii-row' + (item.na_carteira ? " is-in-wallet" : "") + '" data-fii-ticker="' + esc(item.ticker) + '">' +
          '<td data-label="Ticker">' +
            '<div class="fii-ticker-cell">' +
              buildLogoHtml(item, "") +
              "<div><strong>" + esc(item.ticker) + '</strong><span class="fii-name-sub">' + esc(item.nome) + "</span></div>" +
            "</div>" +
          "</td>" +
          '<td data-label="Segmento"><span class="fii-type-tag">' + esc(item.tipo) + '</span><span class="fii-name-sub">' + esc(item.segmento) + "</span></td>" +
          '<td data-label="Selo / Score">' +
            '<button type="button" class="fii-seal-btn fii-pill-' + esc(item.selo_tone || "neutral") + '" data-fii-open="' + esc(item.ticker) + '">' +
              esc(item.selo_label) + (item.score != null ? " · " + esc(item.score) : "") +
            "</button>" +
          "</td>" +
          '<td data-label="Cotação">' + fmtMoney(item.cotacao) + "</td>" +
          '<td data-label="P/VP">' + fmtNum(item.p_vp, 2) + "</td>" +
          '<td data-label="DY 12m">' + (item.dy_12m != null ? fmtNum(item.dy_12m, 2) + "%" : "—") + "</td>" +
          '<td data-label="Vacância">' + (item.vacancia != null ? fmtNum(item.vacancia, 1) + "%" : "—") + "</td>" +
          '<td data-label="PL">' + fmtCompactPl(item.patrimonio_liquido) + "</td>" +
          '<td data-label="Liquidez">' + fmtCompactLiq(item.liquidez_diaria) + "</td>" +
          '<td data-label="Carteira / Sinal">' + walletHtml + "</td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderDividendChart(item) {
    var canvas = modalBody && modalBody.querySelector("#fii-modal-div-chart");
    var emptyEl = modalBody && modalBody.querySelector("[data-fii-div-empty]");
    var monthly = Array.isArray(item.dividendos_mensais) ? item.dividendos_mensais : [];
    if (!canvas || typeof window.Chart === "undefined" || !monthly.length) {
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    var yearsSet = {};
    monthly.forEach(function (m) {
      if (m && m.ano) yearsSet[Number(m.ano)] = true;
    });
    var years = Object.keys(yearsSet).map(Number).sort(function (a, b) { return a - b; });
    if (!years.length) {
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    var currYear = years[years.length - 1];
    var prevYear = years.length >= 2 ? years[years.length - 2] : currYear - 1;

    var prevSeries = MONTH_LABELS.map(function () { return 0; });
    var currSeries = MONTH_LABELS.map(function () { return 0; });
    monthly.forEach(function (m) {
      var idx = Number(m.mes) - 1;
      if (idx < 0 || idx > 11) return;
      if (Number(m.ano) === prevYear) prevSeries[idx] = Number(m.valor) || 0;
      if (Number(m.ano) === currYear) currSeries[idx] = Number(m.valor) || 0;
    });

    var isDark = document.documentElement.getAttribute("data-theme") === "dark";
    var tickColor = isDark ? "#94a3b8" : "#5c6a80";
    var gridColor = isDark ? "rgba(148,163,184,0.16)" : "rgba(20,32,51,0.08)";

    state.divChart = new window.Chart(canvas.getContext("2d"), {
      type: "bar",
      data: {
        labels: MONTH_LABELS,
        datasets: [
          {
            label: String(prevYear),
            data: prevSeries,
            backgroundColor: isDark ? "rgba(148,163,184,0.55)" : "rgba(100,116,139,0.45)",
            borderRadius: 4,
          },
          {
            label: String(currYear),
            data: currSeries,
            backgroundColor: isDark ? "#60a5fa" : "#2563eb",
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            labels: { color: tickColor, boxWidth: 12, font: { size: 11 } },
          },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ctx.dataset.label + ": " + fmtMoney(ctx.parsed.y, 4);
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: tickColor, font: { size: 10.5 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: {
              color: tickColor,
              font: { size: 10.5 },
              callback: function (v) { return "R$ " + fmtNum(v, 2); },
            },
          },
        },
      },
    });
  }

  function renderSegmentChart(item) {
    var canvas = modalBody && modalBody.querySelector("#fii-modal-seg-chart");
    var emptyEl = modalBody && modalBody.querySelector("[data-fii-seg-empty]");
    var segs = Array.isArray(item.portfolio_segmentos) ? item.portfolio_segmentos : [];
    if (!canvas || typeof window.Chart === "undefined" || !segs.length) {
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    var labels = segs.map(function (s) { return s.segmento || "Outro"; });
    var values = segs.map(function (s) { return Number(s.pct) || 0; });
    var colors = segs.map(function (_s, idx) { return DOUGHNUT_COLORS[idx % DOUGHNUT_COLORS.length]; });

    state.segChart = new window.Chart(canvas.getContext("2d"), {
      type: "doughnut",
      data: {
        labels: labels,
        datasets: [
          {
            data: values,
            backgroundColor: colors,
            borderWidth: 2,
            borderColor: document.documentElement.getAttribute("data-theme") === "dark" ? "#1e293b" : "#ffffff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "66%",
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ctx.label + ": " + fmtNum(ctx.parsed, 1) + "%";
              },
            },
          },
        },
      },
    });
  }

  function openModal(ticker) {
    var item = (state.data.itens || []).find(function (x) {
      return String(x.ticker).toUpperCase() === String(ticker).toUpperCase();
    });
    if (!item || !modalBackdrop || !modalBody) return;

    destroyModalCharts();

    if (modalTicker) modalTicker.textContent = item.ticker;
    if (modalSeal) {
      modalSeal.className = "fii-seal-btn fii-pill-" + esc(item.selo_tone || "neutral");
      modalSeal.textContent = item.score != null
        ? item.selo_label + " · " + item.score + "/100"
        : item.selo_label;
    }
    if (modalName) {
      modalName.textContent = item.nome + " · " + item.tipo + " · " + item.segmento;
    }
    if (modalLogo) {
      var initial = esc(item.logo_inicial || item.ticker.slice(0, 2));
      if (item.logo_url) {
        modalLogo.innerHTML =
          '<img src="' + esc(item.logo_url) + '" alt="" onerror="this.parentNode.textContent=\'' + initial + '\';">';
      } else {
        modalLogo.textContent = initial;
      }
    }

    var question = "Analise o FII " + item.ticker + " (" + item.segmento + "): " +
      (item.score != null ? "score " + item.score + "/100 (" + item.selo_label + "), " : "aguardando coleta de indicadores, ") +
      "P/VP " + fmtNum(item.p_vp, 2) +
      ", DY 12m " + fmtNum(item.dy_12m, 2) + "%" +
      (item.vacancia != null ? ", vacância " + fmtNum(item.vacancia, 1) + "%" : "") +
      ". Quais riscos e pontos de atenção devo considerar?";
    if (modalAiLink) {
      modalAiLink.href = "/assistente?q=" + encodeURIComponent(question);
    }

    var walletBlock = "";
    if (item.na_carteira) {
      walletBlock =
        '<div class="fii-modal-wallet fii-status-' + esc(item.sinal_tone || "green") + '">' +
          '<div class="fii-modal-wallet-head">' +
            '<span class="fii-modal-wallet-title">Sua posição · Termômetro</span>' +
            '<span class="fii-signal-pill fii-pill-' + esc(item.sinal_tone || "green") + '">' + esc(item.sinal_label) + "</span>" +
          "</div>" +
          '<p class="fii-modal-wallet-reason">' + esc(item.sinal_justificativa || "") + "</p>" +
          '<div class="fii-modal-ind-grid">' +
            '<div class="fii-modal-ind"><span>Preço médio</span><strong>' + fmtMoney(item.preco_medio) + "</strong></div>" +
            '<div class="fii-modal-ind"><span>Yield on Cost (YoC)</span><strong class="fii-tone-green">' + (item.yoc_pct != null ? fmtNum(item.yoc_pct, 2) + "%" : "—") + "</strong></div>" +
            '<div class="fii-modal-ind"><span>Saldo atual</span><strong>' + fmtMoney(item.saldo_atual) + "</strong></div>" +
            '<div class="fii-modal-ind"><span>Peso na carteira</span><strong>' + fmtNum(item.peso_pct, 1) + "%</strong></div>" +
          "</div>" +
        "</div>";
    }

    var divSummary = item.ultimo_dividendo != null
      ? "Último rendimento de " + fmtMoney(item.ultimo_dividendo, item.ultimo_dividendo < 0.1 ? 3 : 2) +
        " por cota" +
        (item.dividendo_data_com ? " (Data Com: " + fmtBrDate(item.dividendo_data_com) : "") +
        (item.dividendo_data_pag ? (item.dividendo_data_com ? " · Pag: " : " (Pag: ") + fmtBrDate(item.dividendo_data_pag) : "") +
        ((item.dividendo_data_com || item.dividendo_data_pag) ? ")" : "") +
        (item.media_dividendo_12m != null ? " · Média 12m: " + fmtMoney(item.media_dividendo_12m, 3) + "." : ".")
      : "Histórico mensal de proventos indisponível no momento.";

    var segs = Array.isArray(item.portfolio_segmentos) ? item.portfolio_segmentos : [];
    var hasEstimatedSeg = segs.some(function (s) { return s.estimado; });
    var segLegendHtml = segs.map(function (s, idx) {
      var color = DOUGHNUT_COLORS[idx % DOUGHNUT_COLORS.length];
      return (
        '<li>' +
          '<span class="fii-seg-dot" style="background:' + color + '"></span>' +
          '<span class="fii-seg-name">' + esc(s.segmento) + "</span>" +
          '<strong>' + fmtNum(s.pct, 1) + "%</strong>" +
        "</li>"
      );
    }).join("");

    var alertsBlock = "";
    if (item.alertas && item.alertas.length) {
      alertsBlock =
        '<div class="fii-modal-alerts">' +
          "<strong>Pontos de alerta</strong><ul>" +
          item.alertas.map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") +
          "</ul></div>";
    }

    var checklistHtml = (item.criterios || []).map(function (c) {
      var st = c.status || "neutral";
      var ptsLabel = st === "neutral"
        ? "Neutro"
        : fmtNum(c.pontos, c.pontos % 1 === 0 ? 0 : 1) + "/" + esc(c.max_pontos);
      return (
        '<li class="fii-check-item is-' + esc(st) + '">' +
          '<div class="fii-check-head">' +
            '<span class="fii-check-title">' + esc(c.pilar) + "</span>" +
            '<span class="fii-check-pts">' + esc(ptsLabel) + "</span>" +
          "</div>" +
          '<strong class="fii-check-val">' + esc(c.valor_texto) + "</strong>" +
          '<p class="fii-check-det">' + esc(c.detalhe) + "</p>" +
        "</li>"
      );
    }).join("");

    var divDateMeta = item.dividendo_data_com || item.dividendo_data_pag
      ? fmtBrDate(item.dividendo_data_com) + " / " + fmtBrDate(item.dividendo_data_pag)
      : "—";
    var minMax52 = (item.min_52s != null || item.max_52s != null)
      ? fmtMoney(item.min_52s) + " – " + fmtMoney(item.max_52s)
      : "—";

    modalBody.innerHTML =
      '<div class="fii-modal-score-bar">' +
        '<div class="fii-score-track"><span class="fii-score-fill fii-fill-' + esc(item.selo_tone || "neutral") + '" style="width:' + (item.score != null ? Math.max(0, Math.min(100, Number(item.score))) : 0) + '%"></span></div>' +
        '<span class="fii-modal-meta-src">Fonte: ' + esc(item.fonte || "Cache") + (item.gestora ? " · Gestora: " + esc(item.gestora) : "") + "</span>" +
      "</div>" +
      '<div class="fii-modal-ind-grid fii-modal-ind-main">' +
        '<div class="fii-modal-ind"><span>Cotação</span><strong>' + fmtMoney(item.cotacao) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>VP / cota</span><strong>' + fmtMoney(item.vp_cota) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>P/VP</span><strong>' + fmtNum(item.p_vp, 2) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>DY 12m</span><strong>' + (item.dy_12m != null ? fmtNum(item.dy_12m, 2) + "%" : "—") + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Últ. dividendo</span><strong>' + fmtMoney(item.ultimo_dividendo, item.ultimo_dividendo != null && item.ultimo_dividendo < 0.1 ? 3 : 2) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Data Com / Pag</span><strong>' + esc(divDateMeta) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Mín / Máx 52s</span><strong>' + esc(minMax52) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Patrimônio Líq.</span><strong>' + fmtCompactPl(item.patrimonio_liquido) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Liquidez / dia</span><strong>' + fmtCompactLiq(item.liquidez_diaria) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Nº de cotistas</span><strong>' + fmtInt(item.num_cotistas) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Vacância</span><strong>' + (item.vacancia != null ? fmtNum(item.vacancia, 1) + "%" : "—") + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Taxa de adm.</span><strong>' + esc(item.taxa_adm || "—") + "</strong></div>" +
      "</div>" +
      walletBlock +
      '<div class="fii-modal-charts">' +
        '<section class="fii-chart-card">' +
          "<h3>Dividendos mês a mês (ano anterior vs. atual)</h3>" +
          '<div class="fii-chart-box">' +
            '<canvas id="fii-modal-div-chart" aria-label="Gráfico de dividendos mês a mês"></canvas>' +
            '<p class="fii-chart-empty" data-fii-div-empty hidden>Histórico mensal indisponível.</p>' +
          "</div>" +
          '<p class="fii-chart-caption">' + esc(divSummary) + "</p>" +
        "</section>" +
        '<section class="fii-chart-card">' +
          "<h3>Relação por segmento / portfólio</h3>" +
          '<div class="fii-seg-layout">' +
            '<div class="fii-doughnut-box">' +
              '<canvas id="fii-modal-seg-chart" aria-label="Gráfico de alocação por segmento"></canvas>' +
              '<div class="fii-doughnut-center">' +
                "<span>PL</span>" +
                "<strong>" + esc(fmtCompactPl(item.patrimonio_liquido)) + "</strong>" +
              "</div>" +
              '<p class="fii-chart-empty" data-fii-seg-empty hidden>Sem dados de alocação.</p>' +
            "</div>" +
            '<ul class="fii-seg-legend">' + segLegendHtml + "</ul>" +
          "</div>" +
          (hasEstimatedSeg ? '<p class="fii-chart-caption">Composição estimada pelo segmento principal (sem abertura detalhada na fonte pública).</p>' : "") +
        "</section>" +
      "</div>" +
      alertsBlock +
      '<div class="fii-checklist-wrap">' +
        "<h3>Checklist dos 6 pilares</h3>" +
        '<ul class="fii-checklist fii-checklist-grid">' + checklistHtml + "</ul>" +
      "</div>";

    modalBackdrop.hidden = false;
    document.body.classList.add("fii-modal-open");
    renderDividendChart(item);
    renderSegmentChart(item);
  }

  function closeModal() {
    if (!modalBackdrop) return;
    destroyModalCharts();
    modalBackdrop.hidden = true;
    document.body.classList.remove("fii-modal-open");
  }

  function syncFilterInputs() {
    if (searchInput) searchInput.value = state.search;
    if (typeSelect) typeSelect.value = state.tipo;
    if (segSelect) segSelect.value = state.segmento;
    if (minPvpInput) minPvpInput.value = state.minPvp;
    if (maxPvpInput) maxPvpInput.value = state.maxPvp;
    if (minDyInput) minDyInput.value = state.minDy;
    if (maxDyInput) maxDyInput.value = state.maxDy;
    if (maxVacInput) maxVacInput.value = state.maxVac;
    if (minPlInput) minPlInput.value = state.minPlMi;
    if (minLiqInput) minLiqInput.value = state.minLiqMil;
    scopeBtns.forEach(function (b) {
      var active = b.getAttribute("data-fii-scope") === state.scope;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    sealBtns.forEach(function (b) {
      var active = Boolean(state.seals[b.getAttribute("data-fii-seal-filter")]);
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function clearFilters() {
    state.scope = "todos";
    state.search = "";
    state.tipo = "";
    state.segmento = "";
    state.seals = {};
    state.minPvp = "";
    state.maxPvp = "";
    state.minDy = "";
    state.maxDy = "";
    state.maxVac = "";
    state.minPlMi = "";
    state.minLiqMil = "";
    state.sortBy = "default";
    state.sortDir = "desc";
    syncFilterInputs();
    renderTable();
  }

  function applyAuvpPreset() {
    state.scope = "todos";
    state.tipo = "Tijolo";
    state.segmento = "";
    state.seals = { oportunidade: true, viavel: true };
    state.minPvp = "";
    state.maxPvp = "1.00";
    state.minDy = "7";
    state.maxDy = "20";
    state.maxVac = "";
    // Não trava em PL/Liquidez por padrão: só filtra se o usuário preencher manualmente
    state.minPlMi = "";
    state.minLiqMil = "";
    state.sortBy = "score";
    state.sortDir = "desc";
    syncFilterInputs();
    renderTable();
  }

  scopeBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.scope = btn.getAttribute("data-fii-scope") || "todos";
      syncFilterInputs();
      renderTable();
    });
  });

  sealBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var k = btn.getAttribute("data-fii-seal-filter");
      if (!k) return;
      state.seals[k] = !state.seals[k];
      syncFilterInputs();
      renderTable();
    });
  });

  if (presetBtn) presetBtn.addEventListener("click", applyAuvpPreset);
  if (clearBtn) clearBtn.addEventListener("click", clearFilters);
  if (searchInput) searchInput.addEventListener("input", function () { state.search = searchInput.value; renderTable(); });
  if (typeSelect) typeSelect.addEventListener("change", function () { state.tipo = typeSelect.value; renderTable(); });
  if (segSelect) segSelect.addEventListener("change", function () { state.segmento = segSelect.value; renderTable(); });

  function bindRange(el, prop) {
    if (!el) return;
    el.addEventListener("input", function () {
      state[prop] = el.value;
      renderTable();
    });
  }
  bindRange(minPvpInput, "minPvp");
  bindRange(maxPvpInput, "maxPvp");
  bindRange(minDyInput, "minDy");
  bindRange(maxDyInput, "maxDy");
  bindRange(maxVacInput, "maxVac");
  bindRange(minPlInput, "minPlMi");
  bindRange(minLiqInput, "minLiqMil");

  sortBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var key = btn.getAttribute("data-fii-sort");
      if (!key) return;
      if (state.sortBy === key) {
        state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
      } else {
        state.sortBy = key;
        state.sortDir = (key === "ticker" || key === "segmento" || key === "p_vp" || key === "vacancia") ? "asc" : "desc";
      }
      renderTable();
    });
  });

  if (tbody) {
    tbody.addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-fii-open]");
      if (btn) {
        openModal(btn.getAttribute("data-fii-open"));
        return;
      }
      var row = ev.target.closest("tr[data-fii-ticker]");
      if (row) {
        openModal(row.getAttribute("data-fii-ticker"));
      }
    });
  }

  modalCloseBtns.forEach(function (b) {
    b.addEventListener("click", closeModal);
  });
  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", function (ev) {
      if (ev.target === modalBackdrop) closeModal();
    });
  }
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && modalBackdrop && !modalBackdrop.hidden) closeModal();
  });

  if (refreshBtn) {
    refreshBtn.addEventListener("click", function () {
      var url = "/api/investimentos/analise-fiis?refresh=1" + (carteiraId ? "&carteira=" + encodeURIComponent(carteiraId) : "");
      refreshBtn.disabled = true;
      fetch(url, { credentials: "same-origin" })
        .then(function (resp) {
          if (!resp.ok) throw new Error("Falha ao disparar atualização.");
          return resp.json();
        })
        .then(function (payload) {
          state.data = payload;
          if (updatedEl && payload.atualizado_em) {
            updatedEl.textContent = "Atualizado em " + payload.atualizado_em;
          }
          if (alertsEl) {
            var msgs = (payload.avisos || []).slice();
            if (payload.atualizando && !msgs.some(function (m) { return m.indexOf("segundo plano") !== -1; })) {
              msgs.push("Atualização em segundo plano iniciada. Recarregue em alguns instantes para ver novos valores.");
            }
            if (msgs.length) {
              alertsEl.textContent = msgs.join(" · ");
              alertsEl.hidden = false;
            } else {
              alertsEl.hidden = true;
            }
          }
          updateKpis();
          renderTable();
        })
        .catch(function (err) {
          if (alertsEl) {
            alertsEl.textContent = err && err.message ? err.message : "Erro ao atualizar dados.";
            alertsEl.hidden = false;
          }
        })
        .finally(function () {
          refreshBtn.disabled = false;
        });
    });
  }

  updateKpis();
  renderTable();
})();
