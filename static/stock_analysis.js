(function () {
  var root = document.querySelector("[data-stock-root]");
  if (!root) return;

  var dataEl = document.getElementById("stock-analysis-data");
  var initialData = { itens: [], resumo: {}, setores: [], avisos: [] };
  if (dataEl && dataEl.textContent) {
    try { initialData = JSON.parse(dataEl.textContent); } catch (_err) { /* ignore */ }
  }
  if (window.__SHOWCASE_STOCK_DATA__ && Array.isArray(window.__SHOWCASE_STOCK_DATA__.itens)) {
    initialData = window.__SHOWCASE_STOCK_DATA__;
  }

  var state = {
    data: initialData,
    scope: "todos",
    search: "",
    setor: "",
    onlyBesst: false,
    barsiBelowTarget: false,
    seals: {},
    minPl: "",
    maxPl: "",
    minPvp: "",
    maxPvp: "",
    minDy: "",
    maxDy: "",
    minRoe: "",
    maxDivEbitda: "",
    sortBy: "default",
    sortDir: "desc",
    divChart: null,
  };

  var carteiraId = root.getAttribute("data-carteira-id") || "";
  var tbody = root.querySelector("[data-stock-tbody]");
  var resultCountEl = root.querySelector("[data-stock-result-count]");
  var alertsEl = root.querySelector("[data-stock-alerts]");
  var updatedEl = root.querySelector("[data-stock-updated]");
  var refreshBtn = root.querySelector("[data-stock-refresh]");
  var clearBtn = root.querySelector("[data-stock-clear]");
  var presetBtns = root.querySelectorAll("[data-stock-preset]");
  var searchInput = root.querySelector("[data-stock-search]");
  var sectorSelect = root.querySelector("[data-stock-sector]");
  var besstSelect = root.querySelector("[data-stock-besst]");
  var scopeBtns = root.querySelectorAll("[data-stock-scope]");
  var sealBtns = root.querySelectorAll("[data-stock-seal-filter]");
  var sortBtns = root.querySelectorAll("[data-stock-sort]");

  var minPlInput = root.querySelector('[data-stock-min="p_l"]');
  var maxPlInput = root.querySelector('[data-stock-max="p_l"]');
  var minPvpInput = root.querySelector('[data-stock-min="p_vp"]');
  var maxPvpInput = root.querySelector('[data-stock-max="p_vp"]');
  var minDyInput = root.querySelector('[data-stock-min="dy_12m"]');
  var maxDyInput = root.querySelector('[data-stock-max="dy_12m"]');
  var minRoeInput = root.querySelector('[data-stock-min="roe"]');
  var maxDivInput = root.querySelector('[data-stock-max="div_liq_ebitda"]');

  var modalBackdrop = root.querySelector("[data-stock-modal-backdrop]");
  var modalTicker = root.querySelector("[data-stock-modal-ticker]");
  var modalSeal = root.querySelector("[data-stock-modal-seal]");
  var modalName = root.querySelector("[data-stock-modal-name]");
  var modalLogo = root.querySelector("[data-stock-modal-logo]");
  var modalBody = root.querySelector("[data-stock-modal-body]");
  var modalAiLink = root.querySelector("[data-stock-modal-ai]");
  var modalCloseBtns = root.querySelectorAll("[data-stock-modal-close]");

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function fmtNum(val, dec) {
    if (val == null || isNaN(Number(val))) return "—";
    return Number(val).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function fmtMoney(val) {
    return (val == null || isNaN(Number(val))) ? "—" : "R$ " + fmtNum(val, 2);
  }

  function fmtCompact(val) {
    if (val == null || isNaN(Number(val))) return "—";
    var n = Number(val);
    if (n >= 1e9) return "R$ " + fmtNum(n / 1e9, 1) + " bi";
    if (n >= 1e6) return "R$ " + fmtNum(n / 1e6, 0) + " mi";
    return "R$ " + fmtNum(n, 0);
  }

  function optNum(str) {
    var clean = String(str || "").trim().replace(",", ".");
    if (!clean) return null;
    var n = Number(clean);
    return isFinite(n) ? n : null;
  }

  function buildLogoHtml(item) {
    var initial = esc(item.logo_inicial || (item.ticker || "AC").slice(0, 2));
    if (item.logo_url) {
      return '<span class="fii-logo-wrap" aria-hidden="true"><img src="' + esc(item.logo_url) + '" alt="" loading="lazy" onerror="this.parentNode.textContent=\'' + initial + '\';"></span>';
    }
    return '<span class="fii-logo-wrap" aria-hidden="true">' + initial + "</span>";
  }

  function destroyChart() {
    if (state.divChart) { state.divChart.destroy(); state.divChart = null; }
  }

  function updateKpis() {
    var items = state.data.itens || [];
    var walletCount = items.filter(function (x) { return x.na_carteira; }).length;
    var oportCount = items.filter(function (x) { return x.selo === "oportunidade"; }).length;
    var viavelCount = items.filter(function (x) { return x.selo === "viavel"; }).length;
    var set = function (sel, val) { var el = root.querySelector(sel); if (el) el.textContent = String(val); };
    set("[data-stock-kpi-total]", items.length);
    set("[data-stock-kpi-wallet]", walletCount);
    set("[data-stock-kpi-oportunidade]", oportCount);
    set("[data-stock-kpi-viavel]", viavelCount);
    set("[data-stock-scope-all-count]", items.length);
    set("[data-stock-scope-wallet-count]", walletCount);
  }

  function getFilteredItems() {
    var items = (state.data.itens || []).slice();
    var q = state.search.trim().toLowerCase();
    var activeSeals = Object.keys(state.seals).filter(function (k) { return state.seals[k]; });
    var minPl = optNum(state.minPl), maxPl = optNum(state.maxPl);
    var minPvp = optNum(state.minPvp), maxPvp = optNum(state.maxPvp);
    var minDy = optNum(state.minDy), maxDy = optNum(state.maxDy);
    var minRoe = optNum(state.minRoe), maxDiv = optNum(state.maxDivEbitda);

    var filtered = items.filter(function (it) {
      if (state.scope === "carteira" && !it.na_carteira) return false;
      if (state.setor && it.setor !== state.setor) return false;
      if (state.onlyBesst && !it.is_besst) return false;
      if (state.barsiBelowTarget && (it.cotacao == null || it.preco_teto_barsi == null || Number(it.cotacao) > Number(it.preco_teto_barsi))) return false;
      if (activeSeals.length && activeSeals.indexOf(it.selo) === -1) return false;
      if (q) {
        var hay = ((it.ticker || "") + " " + (it.nome || "") + " " + (it.setor || "") + " " + (it.subsetor || "")).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      if (minPl != null && (it.p_l == null || Number(it.p_l) < minPl)) return false;
      if (maxPl != null && (it.p_l == null || Number(it.p_l) > maxPl)) return false;
      if (minPvp != null && (it.p_vp == null || Number(it.p_vp) < minPvp)) return false;
      if (maxPvp != null && (it.p_vp == null || Number(it.p_vp) > maxPvp)) return false;
      if (minDy != null && (it.dy_12m == null || Number(it.dy_12m) < minDy)) return false;
      if (maxDy != null && (it.dy_12m == null || Number(it.dy_12m) > maxDy)) return false;
      if (minRoe != null && (it.roe == null || Number(it.roe) < minRoe)) return false;
      if (maxDiv != null && it.div_liq_ebitda != null && Number(it.div_liq_ebitda) > maxDiv) return false;
      return true;
    });

    filtered.sort(function (a, b) {
      if (state.sortBy === "default") {
        if (Boolean(a.na_carteira) !== Boolean(b.na_carteira)) return a.na_carteira ? -1 : 1;
        var sa = a.score == null ? -1 : Number(a.score);
        var sb = b.score == null ? -1 : Number(b.score);
        return sb - sa;
      }
      var dir = state.sortDir === "asc" ? 1 : -1;
      var k = state.sortBy;
      if (k === "ticker" || k === "setor") return String(a[k] || "").localeCompare(String(b[k] || ""), "pt-BR") * dir;
      var va = a[k], vb = b[k];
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
    if (resultCountEl) resultCountEl.textContent = rows.length + (rows.length === 1 ? " ação" : " ações");
    sortBtns.forEach(function (btn) {
      var k = btn.getAttribute("data-stock-sort");
      btn.classList.toggle("is-sorted", k === state.sortBy);
      btn.setAttribute("data-dir", k === state.sortBy ? state.sortDir : "");
    });
    if (!rows.length) {
      tbody.innerHTML = '<tr><td data-label="Resultado" colspan="10" class="fii-empty-cell">Nenhuma ação encontrada com os filtros atuais.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(function (it) {
      var besst = it.is_besst ? ' <span class="stock-besst-badge">BESST</span>' : "";
      var walletHtml = it.na_carteira
        ? '<div class="fii-wallet-cell"><span class="fii-signal-pill fii-pill-' + esc(it.sinal_tone || "neutral") + '">' + esc(it.sinal_label) + '</span><span class="fii-name-sub">Peso ' + fmtNum(it.peso_pct, 1) + "% · PM " + fmtMoney(it.preco_medio) + "</span></div>"
        : '<span class="fii-muted">Fora da carteira</span>';
      return (
        '<tr class="fii-row' + (it.na_carteira ? " is-in-wallet" : "") + '" data-stock-ticker="' + esc(it.ticker) + '">' +
          '<td data-label="Ticker"><div class="fii-ticker-cell">' + buildLogoHtml(it) + "<div><strong>" + esc(it.ticker) + besst + '</strong><span class="fii-name-sub">' + esc(it.nome) + "</span></div></div></td>" +
          '<td data-label="Setor"><span class="fii-type-tag">' + esc(it.setor) + '</span><span class="fii-name-sub">' + esc(it.subsetor || "") + "</span></td>" +
          '<td data-label="Selo / Score"><button type="button" class="fii-seal-btn fii-pill-' + esc(it.selo_tone || "neutral") + '" data-stock-open="' + esc(it.ticker) + '">' + esc(it.selo_label) + (it.score != null ? " · " + esc(it.score) : "") + "</button></td>" +
          '<td data-label="Cotação">' + fmtMoney(it.cotacao) + "</td>" +
          '<td data-label="Teto Barsi">' + fmtMoney(it.preco_teto_barsi) + "</td>" +
          '<td data-label="Graham">' + fmtMoney(it.preco_justo_graham) + "</td>" +
          '<td data-label="P/L">' + fmtNum(it.p_l, 1) + "</td>" +
          '<td data-label="ROE">' + (it.roe != null ? fmtNum(it.roe, 1) + "%" : "—") + "</td>" +
          '<td data-label="DY 12m">' + (it.dy_12m != null ? fmtNum(it.dy_12m, 1) + "%" : "—") + "</td>" +
          '<td data-label="Carteira / Sinal">' + walletHtml + "</td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderChecklist(items) {
    return (items || []).map(function (c) {
      var st = c.status || "neutral";
      var pts = st === "neutral" ? "Neutro" : fmtNum(c.pontos, c.pontos % 1 === 0 ? 0 : 1) + "/" + esc(c.max_pontos);
      return (
        '<li class="fii-check-item is-' + esc(st) + '">' +
          '<div class="fii-check-head"><span class="fii-check-title">' + esc(c.pilar) + '</span><span class="fii-check-pts">' + esc(pts) + "</span></div>" +
          '<strong class="fii-check-val">' + esc(c.valor_texto) + "</strong>" +
          '<p class="fii-check-det">' + esc(c.detalhe) + "</p>" +
        "</li>"
      );
    }).join("");
  }

  function openModal(ticker) {
    var it = (state.data.itens || []).find(function (x) { return String(x.ticker).toUpperCase() === String(ticker).toUpperCase(); });
    if (!it || !modalBackdrop || !modalBody) return;
    destroyChart();

    if (modalTicker) modalTicker.textContent = it.ticker + (it.is_besst ? " · BESST" : "");
    if (modalSeal) {
      modalSeal.className = "fii-seal-btn fii-pill-" + esc(it.selo_tone || "neutral");
      modalSeal.textContent = it.score != null ? it.selo_label + " · " + it.score + "/100" : it.selo_label;
    }
    if (modalName) modalName.textContent = it.nome + " · " + it.setor + (it.subsetor ? " / " + it.subsetor : "");
    if (modalLogo) {
      var initial = esc(it.logo_inicial || it.ticker.slice(0, 2));
      modalLogo.innerHTML = it.logo_url
        ? '<img src="' + esc(it.logo_url) + '" alt="" onerror="this.parentNode.textContent=\'' + initial + '\';">'
        : initial;
    }
    if (modalAiLink) {
      var q = "Analise a ação " + it.ticker + " (" + it.setor + ") pelos critérios de Warren Buffett e Luiz Barsi: " +
        "cotação " + fmtMoney(it.cotacao) + ", Preço Teto Barsi " + fmtMoney(it.preco_teto_barsi) +
        ", Preço Justo Graham " + fmtMoney(it.preco_justo_graham) + ", ROE " + fmtNum(it.roe, 1) +
        "%, DY 12m " + fmtNum(it.dy_12m, 1) + "%. Quais os principais riscos?";
      modalAiLink.href = "/assistente?q=" + encodeURIComponent(q);
    }

    var marginBarsiTxt = it.margem_barsi_pct != null ? (it.margem_barsi_pct >= 0 ? "Margem +" : "Acima ") + fmtNum(it.margem_barsi_pct, 1) + "%" : "—";
    var marginGrahamTxt = it.margem_graham_pct != null ? (it.margem_graham_pct >= 0 ? "Margem +" : "Acima ") + fmtNum(it.margem_graham_pct, 1) + "%" : "—";

    var walletBlock = it.na_carteira
      ? '<div class="fii-modal-wallet fii-status-' + esc(it.sinal_tone || "green") + '">' +
          '<div class="fii-modal-wallet-head"><span class="fii-modal-wallet-title">Sua posição · Termômetro</span><span class="fii-signal-pill fii-pill-' + esc(it.sinal_tone || "neutral") + '">' + esc(it.sinal_label) + "</span></div>" +
          '<p class="fii-modal-wallet-reason">' + esc(it.sinal_justificativa || "") + "</p>" +
          '<div class="fii-modal-ind-grid">' +
            '<div class="fii-modal-ind"><span>Preço médio</span><strong>' + fmtMoney(it.preco_medio) + "</strong></div>" +
            '<div class="fii-modal-ind"><span>Yield on Cost (YoC)</span><strong class="fii-tone-green">' + (it.yoc_pct != null ? fmtNum(it.yoc_pct, 2) + "%" : "—") + "</strong></div>" +
            '<div class="fii-modal-ind"><span>Saldo atual</span><strong>' + fmtMoney(it.saldo_atual) + "</strong></div>" +
            '<div class="fii-modal-ind"><span>Peso na carteira</span><strong>' + fmtNum(it.peso_pct, 1) + "%</strong></div>" +
          "</div></div>"
      : "";

    modalBody.innerHTML =
      '<div class="stock-price-compare">' +
        '<div class="stock-compare-card"><span>Cotação atual</span><strong>' + fmtMoney(it.cotacao) + '</strong><small>Mín/Máx 52s: ' + fmtMoney(it.min_52s) + " – " + fmtMoney(it.max_52s) + "</small></div>" +
        '<div class="stock-compare-card is-barsi"><span>Preço Teto (Barsi · 6%)</span><strong>' + fmtMoney(it.preco_teto_barsi) + "</strong><small>" + esc(marginBarsiTxt) + " · Score Barsi: " + (it.score_barsi != null ? it.score_barsi : "—") + "</small></div>" +
        '<div class="stock-compare-card is-graham"><span>Preço Justo (Graham)</span><strong>' + fmtMoney(it.preco_justo_graham) + "</strong><small>" + esc(marginGrahamTxt) + " · Score Buffett: " + (it.score_buffett != null ? it.score_buffett : "—") + "</small></div>" +
      "</div>" +
      '<div class="fii-modal-ind-grid fii-modal-ind-main">' +
        '<div class="fii-modal-ind"><span>P/L</span><strong>' + fmtNum(it.p_l, 1) + "x</strong></div>" +
        '<div class="fii-modal-ind"><span>P/VP</span><strong>' + fmtNum(it.p_vp, 2) + "</strong></div>" +
        '<div class="fii-modal-ind"><span>ROE</span><strong>' + (it.roe != null ? fmtNum(it.roe, 1) + "%" : "—") + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Margem Líq.</span><strong>' + (it.margem_liquida != null ? fmtNum(it.margem_liquida, 1) + "%" : "—") + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Dív.Líq./EBITDA</span><strong>' + (it.div_liq_ebitda != null ? fmtNum(it.div_liq_ebitda, 1) + "x" : "—") + "</strong></div>" +
        '<div class="fii-modal-ind"><span>DY 12m / 5a</span><strong>' + (it.dy_12m != null ? fmtNum(it.dy_12m, 1) + "%" : "—") + " / " + (it.dy_medio_5a != null ? fmtNum(it.dy_medio_5a, 1) + "%" : "—") + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Payout</span><strong>' + (it.payout != null ? fmtNum(it.payout, 0) + "%" : "—") + "</strong></div>" +
        '<div class="fii-modal-ind"><span>Valor de mercado</span><strong>' + fmtCompact(it.valor_mercado) + "</strong></div>" +
      "</div>" +
      walletBlock +
      '<section class="fii-chart-card">' +
        "<h3>Dividendos por ação — últimos 5 anos (DPA médio: " + fmtMoney(it.dpa_medio) + ")</h3>" +
        '<div class="fii-chart-box"><canvas id="stock-modal-div-chart" aria-label="Dividendos anuais"></canvas><p class="fii-chart-empty" data-stock-div-empty hidden>Histórico anual indisponível.</p></div>' +
      "</section>" +
      '<div class="fii-modal-charts">' +
        '<div class="fii-checklist-wrap"><h3>Pilares Warren Buffett</h3><ul class="fii-checklist">' + renderChecklist(it.criterios_buffett) + "</ul></div>" +
        '<div class="fii-checklist-wrap"><h3>Pilares Luiz Barsi (BESST)</h3><ul class="fii-checklist">' + renderChecklist(it.criterios_barsi) + "</ul></div>" +
      "</div>";

    modalBackdrop.hidden = false;
    document.body.classList.add("fii-modal-open");

    var canvas = modalBody.querySelector("#stock-modal-div-chart");
    var emptyEl = modalBody.querySelector("[data-stock-div-empty]");
    var annual = Array.isArray(it.dividendos_anuais) ? it.dividendos_anuais : [];
    if (canvas && typeof window.Chart !== "undefined" && annual.length) {
      var isDark = document.documentElement.getAttribute("data-theme") === "dark";
      var tickColor = isDark ? "#94a3b8" : "#5c6a80";
      var gridColor = isDark ? "rgba(148,163,184,0.16)" : "rgba(20,32,51,0.08)";
      state.divChart = new window.Chart(canvas.getContext("2d"), {
        type: "bar",
        data: {
          labels: annual.map(function (a) { return String(a.ano); }),
          datasets: [{
            label: "Provento por ação (R$)",
            data: annual.map(function (a) { return Number(a.valor) || 0; }),
            backgroundColor: isDark ? "#34d399" : "#0f766e",
            borderRadius: 6,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: tickColor } },
            y: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: tickColor, callback: function (v) { return "R$ " + fmtNum(v, 2); } } },
          },
        },
      });
    } else if (emptyEl) {
      emptyEl.hidden = false;
    }
  }

  function closeModal() {
    if (!modalBackdrop) return;
    destroyChart();
    modalBackdrop.hidden = true;
    document.body.classList.remove("fii-modal-open");
  }

  function syncInputs() {
    if (searchInput) searchInput.value = state.search;
    if (sectorSelect) sectorSelect.value = state.setor;
    if (besstSelect) besstSelect.value = state.onlyBesst ? "1" : "";
    if (minPlInput) minPlInput.value = state.minPl;
    if (maxPlInput) maxPlInput.value = state.maxPl;
    if (minPvpInput) minPvpInput.value = state.minPvp;
    if (maxPvpInput) maxPvpInput.value = state.maxPvp;
    if (minDyInput) minDyInput.value = state.minDy;
    if (maxDyInput) maxDyInput.value = state.maxDy;
    if (minRoeInput) minRoeInput.value = state.minRoe;
    if (maxDivInput) maxDivInput.value = state.maxDivEbitda;
    scopeBtns.forEach(function (b) {
      var active = b.getAttribute("data-stock-scope") === state.scope;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    sealBtns.forEach(function (b) {
      var active = Boolean(state.seals[b.getAttribute("data-stock-seal-filter")]);
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function clearFilters() {
    state.scope = "todos"; state.search = ""; state.setor = "";
    state.onlyBesst = false; state.barsiBelowTarget = false; state.seals = {};
    state.minPl = ""; state.maxPl = ""; state.minPvp = ""; state.maxPvp = "";
    state.minDy = ""; state.maxDy = ""; state.minRoe = ""; state.maxDivEbitda = "";
    state.sortBy = "default"; state.sortDir = "desc";
    syncInputs(); renderTable();
  }

  presetBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      clearFilters();
      if (btn.getAttribute("data-stock-preset") === "buffett") {
        state.minRoe = "15"; state.maxDivEbitda = "2.0"; state.maxPl = "15";
        state.sortBy = "score_buffett"; state.sortDir = "desc";
      } else {
        state.onlyBesst = true; state.minDy = "6"; state.barsiBelowTarget = true;
        state.sortBy = "score_barsi"; state.sortDir = "desc";
      }
      syncInputs(); renderTable();
    });
  });

  if (clearBtn) clearBtn.addEventListener("click", clearFilters);
  if (searchInput) searchInput.addEventListener("input", function () { state.search = searchInput.value; renderTable(); });
  if (sectorSelect) sectorSelect.addEventListener("change", function () { state.setor = sectorSelect.value; renderTable(); });
  if (besstSelect) besstSelect.addEventListener("change", function () { state.onlyBesst = besstSelect.value === "1"; renderTable(); });
  scopeBtns.forEach(function (b) { b.addEventListener("click", function () { state.scope = b.getAttribute("data-stock-scope") || "todos"; syncInputs(); renderTable(); }); });
  sealBtns.forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-stock-seal-filter"); if (!k) return; state.seals[k] = !state.seals[k]; syncInputs(); renderTable(); }); });

  function bind(el, prop) { if (el) el.addEventListener("input", function () { state[prop] = el.value; renderTable(); }); }
  bind(minPlInput, "minPl"); bind(maxPlInput, "maxPl");
  bind(minPvpInput, "minPvp"); bind(maxPvpInput, "maxPvp");
  bind(minDyInput, "minDy"); bind(maxDyInput, "maxDy");
  bind(minRoeInput, "minRoe"); bind(maxDivInput, "maxDivEbitda");

  sortBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var k = btn.getAttribute("data-stock-sort");
      if (!k) return;
      if (state.sortBy === k) state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
      else { state.sortBy = k; state.sortDir = (k === "ticker" || k === "setor" || k === "p_l") ? "asc" : "desc"; }
      renderTable();
    });
  });

  if (tbody) {
    tbody.addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-stock-open]");
      if (btn) { openModal(btn.getAttribute("data-stock-open")); return; }
      var row = ev.target.closest("tr[data-stock-ticker]");
      if (row) openModal(row.getAttribute("data-stock-ticker"));
    });
  }
  modalCloseBtns.forEach(function (b) { b.addEventListener("click", closeModal); });
  if (modalBackdrop) modalBackdrop.addEventListener("click", function (ev) { if (ev.target === modalBackdrop) closeModal(); });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && modalBackdrop && !modalBackdrop.hidden) closeModal(); });

  if (refreshBtn) {
    refreshBtn.addEventListener("click", function () {
      var url = "/api/investimentos/analise-acoes?refresh=1" + (carteiraId ? "&carteira=" + encodeURIComponent(carteiraId) : "");
      refreshBtn.disabled = true;
      fetch(url, { credentials: "same-origin" })
        .then(function (r) { if (!r.ok) throw new Error("Falha ao disparar atualização."); return r.json(); })
        .then(function (payload) {
          state.data = payload;
          if (updatedEl && payload.atualizado_em) updatedEl.textContent = "Atualizado em " + payload.atualizado_em;
          if (alertsEl) {
            var msgs = (payload.avisos || []).slice();
            if (payload.atualizando && !msgs.some(function (m) { return m.indexOf("segundo plano") !== -1; })) {
              msgs.push("Atualização em segundo plano iniciada. Recarregue em instantes.");
            }
            alertsEl.hidden = !msgs.length;
            alertsEl.textContent = msgs.join(" · ");
          }
          updateKpis(); renderTable();
        })
        .catch(function (err) {
          if (alertsEl) { alertsEl.textContent = (err && err.message) || "Erro ao atualizar."; alertsEl.hidden = false; }
        })
        .finally(function () { refreshBtn.disabled = false; });
    });
  }

  updateKpis(); renderTable();
})();
