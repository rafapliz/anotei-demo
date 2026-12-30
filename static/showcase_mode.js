(function () {
  var banner = document.createElement("div");
  banner.setAttribute("role", "status");
  banner.style.cssText =
    "position:sticky;top:0;z-index:999;display:flex;align-items:center;justify-content:center;" +
    "gap:8px;padding:7px 14px;background:#6750a4;color:#fff;font-size:12.5px;font-weight:650;" +
    "text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.18);";
  banner.textContent = "Modo Vitrine (dados fictícios) — somente visualização";
  if (document.body) {
    document.body.insertBefore(banner, document.body.firstChild);
  }

  function showToast(msg) {
    var old = document.getElementById("showcase-toast");
    if (old) old.remove();
    var toast = document.createElement("div");
    toast.id = "showcase-toast";
    toast.setAttribute("role", "alert");
    toast.style.cssText =
      "position:fixed;right:18px;bottom:18px;z-index:1000;max-width:340px;" +
      "padding:12px 16px;border-radius:12px;background:#1f1a24;color:#fff;" +
      "font-size:13px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.28);";
    toast.textContent = msg;
    document.body.appendChild(toast);
    window.setTimeout(function () { toast.remove(); }, 3200);
  }

  document.addEventListener("submit", function (ev) {
    ev.preventDefault();
    showToast("Ação desabilitada na vitrine estática — use o ambiente de testes para cadastrar dados.");
  }, true);

  document.addEventListener("click", function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest("[data-showcase-disabled],a[href='#vitrine-desabilitado']") : null;
    if (el) {
      ev.preventDefault();
      showToast("Ação desabilitada na vitrine estática — use o ambiente de testes para cadastrar dados.");
    }
  }, true);

  // Intercepta chamadas /api/investimentos/analise-fiis na vitrine estática
  if (window.__SHOWCASE_FII_DATA__ && typeof window.fetch === "function") {
    var realFetchFii = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (url.indexOf("/api/investimentos/analise-fiis") !== -1) {
        return Promise.resolve(new Response(JSON.stringify(window.__SHOWCASE_FII_DATA__), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }
      return realFetchFii(input, init);
    };
  }

  // Intercepta chamadas /api/mercado/* para o Radar de Mercado funcionar 100% offline
  if (window.__SHOWCASE_MARKET_DATA__ && typeof window.fetch === "function") {
    var realFetch = window.fetch.bind(window);
    var market = window.__SHOWCASE_MARKET_DATA__;
    var allAssets = [].concat(market.tape || [], market.watchlist || []);
    var periodDays = { "1mo": 31, "3mo": 93, "6mo": 184, "1y": 366 };
    var periodLabels = { "1mo": "1M", "3mo": "3M", "6mo": "6M", "1y": "1A" };

    function sliceAsset(asset, period) {
      if (!asset) return null;
      var p = periodDays[period] ? period : "6mo";
      var full = asset.historico_completo || asset.historico || [];
      if (!full.length) return asset;
      var lastIso = full[full.length - 1].data;
      var endMs = Date.parse(lastIso + "T00:00:00Z");
      var cutoffMs = endMs - periodDays[p] * 86400000;
      var filtered = full.filter(function (pt) { return Date.parse(pt.data + "T00:00:00Z") >= cutoffMs; });
      if (!filtered.length) filtered = full;
      var vals = filtered.map(function (pt) { return pt.valor; });
      var first = vals[0], last = vals[vals.length - 1];
      var pct = first ? ((last - first) / first) * 100 : 0;
      return Object.assign({}, asset, {
        periodo: p,
        periodo_label: periodLabels[p],
        historico: filtered,
        max_periodo: Math.max.apply(null, vals),
        min_periodo: Math.min.apply(null, vals),
        variacao_periodo_pct: Math.round(pct * 100) / 100,
      });
    }

    function jsonResp(payload, status) {
      return Promise.resolve(new Response(JSON.stringify(payload), {
        status: status || 200,
        headers: { "Content-Type": "application/json" },
      }));
    }

    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (url.indexOf("/api/mercado/watchlist") !== -1) {
        var wlTickers = (market.watchlist || []).map(function (a) { return a.ticker; });
        return jsonResp({ ok: true, tickers: wlTickers, customizada: false, padrao: wlTickers }, 200);
      }
      if (url.indexOf("/api/mercado/dados") !== -1) {
        return jsonResp(market, 200);
      }
      if (url.indexOf("/api/mercado/carteira") !== -1) {
        var walletItems = allAssets.filter(function (a) { return a.in_portfolio; });
        return jsonResp({
          tickers: (market.wallet && market.wallet.tickers) || [],
          base_tickers: (market.wallet && market.wallet.base_tickers) || [],
          ativos: walletItems,
        }, 200);
      }
      var ativoMatch = url.match(/\/api\/mercado\/ativo\/([^?]+)(?:\?(.*))?$/);
      if (ativoMatch) {
        var sym = decodeURIComponent(ativoMatch[1]);
        var qs = ativoMatch[2] || "";
        var pMatch = qs.match(/periodo=([a-z0-9]+)/i);
        var per = pMatch ? pMatch[1].toLowerCase() : "6mo";
        var found = allAssets.find(function (a) { return a.ticker.toUpperCase() === sym.toUpperCase(); });
        return found ? jsonResp(sliceAsset(found, per), 200) : jsonResp({ detail: "Ativo não encontrado na vitrine." }, 404);
      }
      if (url.indexOf("/api/mercado/buscar") !== -1) {
        return jsonResp({ detail: "Busca online desabilitada na vitrine estática." }, 404);
      }
      return realFetch(input, init);
    };
  }
})();
