(() => {
  // --- Parsing / formatting decimal helpers (exact integer scaling) ---
  function parseDecimalToScaled(raw, scale) {
    if (raw === null || raw === undefined) return null;
    let s = String(raw).trim().replace(/R\$/gi, "").replace(/\u00a0/g, "").replace(/\s+/g, "");
    if (!s) return null;
    if (s.includes(",")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else if ((s.match(/\./g) || []).length > 1) {
      const idx = s.lastIndexOf(".");
      s = s.slice(0, idx).replace(/\./g, "") + s.slice(idx);
    }
    if (!/^[+-]?\d+(?:\.\d+)?$/.test(s)) return null;
    const neg = s.startsWith("-");
    const clean = s.replace(/^[+-]/, "");
    const parts = clean.split(".");
    const intPart = parts[0];
    const fracPart = (parts[1] || "").padEnd(scale, "0").slice(0, scale);
    const val = BigInt(intPart + fracPart);
    return neg ? -val : val;
  }

  function formatScaledBrl(value, scale) {
    const neg = value < 0n;
    const abs = neg ? -value : value;
    const div = 10n ** BigInt(scale);
    const intPart = abs / div;
    const fracPart = String(abs % div).padStart(scale, "0");
    const grouped = intPart.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${neg ? "-" : ""}R$ ${grouped},${fracPart}`;
  }

  function roundDiv(num, denom) {
    if (denom === 0n) return 0n;
    const neg = (num < 0n) !== (denom < 0n);
    const a = num < 0n ? -num : num;
    const b = denom < 0n ? -denom : denom;
    const q = (a + b / 2n) / b;
    return neg ? -q : q;
  }

  function formatQtyFromScaled(value) {
    const neg = value < 0n;
    const abs = neg ? -value : value;
    const div = 100000000n;
    const intPart = abs / div;
    let fracPart = String(abs % div).padStart(8, "0").replace(/0+$/, "");
    const grouped = intPart.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${neg ? "-" : ""}${grouped}${fracPart ? "," + fracPart : ""}`;
  }

  function formatPriceFromScaled(value) {
    // value em escala 1e6 -> arredonda para centavos (1e2) e exibe sempre 2 casas
    const cents = roundDiv(value, 10000n);
    return formatScaledBrl(cents, 2);
  }

  function formatPlainDecimal(value, scale) {
    const neg = value < 0n;
    const abs = neg ? -value : value;
    const div = 10n ** BigInt(scale);
    const intPart = abs / div;
    const fracPart = String(abs % div).padStart(scale, "0");
    return `${neg ? "-" : ""}${intPart},${fracPart}`;
  }

  // --- Charts (Resumo donut & Proventos monthly bar) ---
  function renderInvestmentCharts() {
    const chartNode = document.getElementById("inv-chart-data");
    if (!chartNode || typeof Chart === "undefined") return;
    let payload = {};
    try {
      payload = JSON.parse(chartNode.textContent || "{}");
    } catch (_err) {
      return;
    }
    const palette = ["#3b5bfd", "#0f766e", "#b45309", "#6d56f5", "#be123c", "#0891b2", "#64748b"];
    const styles = getComputedStyle(document.documentElement);
    const primaryColor = styles.getPropertyValue("--primary").trim() || "#3b5bfd";
    const textColor = styles.getPropertyValue("--text-secondary").trim() || "#666";
    const gridColor = styles.getPropertyValue("--outline").trim() || "#ddd";
    const money = (v) =>
      new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);

    try {
      const donutCanvas = document.getElementById("inv-class-donut");
      const rosca = Array.isArray(payload.rosca) ? payload.rosca : [];
      if (donutCanvas && rosca.length > 0 && rosca.some((r) => (Number(r.total) || 0) > 0)) {
        new Chart(donutCanvas, {
          type: "doughnut",
          data: {
            labels: rosca.map((r) => r.nome || ""),
            datasets: [{
              data: rosca.map((r) => Number(r.total) || 0),
              backgroundColor: rosca.map((_, i) => palette[i % palette.length]),
              borderWidth: 0,
            }],
          },
          options: {
            maintainAspectRatio: false,
            cutout: "66%",
            plugins: {
              legend: { display: false },
              tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${money(ctx.raw)}` } },
            },
          },
        });
      }
    } catch (_err) {
      // Falha isolada no gráfico de rosca não afeta os demais controles da página.
    }

    try {
      const monthlyCanvas = document.getElementById("inv-proventos-chart");
      const monthly = Array.isArray(payload.proventos_mensais) ? payload.proventos_mensais : [];
      if (monthlyCanvas && monthly.length > 0 && monthly.some((r) => (Number(r.total) || 0) > 0)) {
        new Chart(monthlyCanvas, {
          type: "bar",
          data: {
            labels: monthly.map((r) => r.label || ""),
            datasets: [{
              label: "Proventos",
              data: monthly.map((r) => Number(r.total) || 0),
              backgroundColor: primaryColor,
              borderRadius: 6,
              maxBarThickness: 36,
            }],
          },
          options: {
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: { callbacks: { label: (ctx) => money(ctx.raw) } },
            },
            scales: {
              x: { grid: { display: false }, ticks: { color: textColor } },
              y: {
                beginAtZero: true,
                grid: { color: gridColor },
                ticks: { color: textColor, callback: (v) => money(v) },
              },
            },
          },
        });
      }
    } catch (_err) {
      // Falha isolada no gráfico mensal não afeta os demais controles da página.
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderInvestmentCharts);
  } else {
    renderInvestmentCharts();
  }

  // --- "＋ Novo aporte" smart form ---
  document.querySelectorAll("[data-inv-aporte-form]").forEach((form) => {
    const grupoInputs = Array.from(form.querySelectorAll("[data-inv-grupo]"));
    const assetSelect = form.querySelector("[data-inv-asset-select]");
    const newAssetBox = form.querySelector("[data-inv-new-asset]");
    const classSelect = form.querySelector("[data-inv-bolsa-class]");
    const tickerInput = form.querySelector("[data-inv-ticker]");
    const nameInput = form.querySelector("[data-inv-name]");
    const lookupStatus = form.querySelector("[data-inv-lookup-status]");
    const tipoSelect = form.querySelector("[data-inv-mov-tipo]");
    const qtyInput = form.querySelector("[data-inv-qty]");
    const priceInput = form.querySelector("[data-inv-price]");
    const costsInput = form.querySelector("[data-inv-costs]");
    const totalInput = form.querySelector("[data-inv-total]");
    const appliedLabel = form.querySelector("[data-inv-applied-label]");
    const appliedInput = form.querySelector("[data-inv-applied]");

    function currentGrupo() {
      const checked = grupoInputs.find((el) => el.type !== "radio" || el.checked);
      return checked ? checked.value : (grupoInputs[0] ? grupoInputs[0].value : "bolsa");
    }

    function setSectionEnabled(selector, enabled) {
      form.querySelectorAll(selector).forEach((el) => {
        el.hidden = !enabled;
        el.querySelectorAll("input, select, textarea").forEach((field) => {
          field.disabled = !enabled;
        });
      });
    }

    function filterAssetsByGrupo(grupo) {
      if (!assetSelect) return;
      let currentValid = false;
      Array.from(assetSelect.options).forEach((opt) => {
        if (!opt.value || opt.value === "__novo__") {
          opt.hidden = false;
          opt.disabled = false;
          if (opt.value === assetSelect.value) currentValid = true;
          return;
        }
        const cls = opt.getAttribute("data-classe") || "";
        const isBrl = cls === "tesouro" || cls === "renda_fixa" || cls === "previdencia" || cls === "conta_remunerada";
        const show =
          (grupo === "bolsa" && !isBrl) ||
          (grupo === "tesouro" && cls === "tesouro") ||
          (grupo === "renda_fixa" && cls === "renda_fixa") ||
          (grupo === "previdencia" && cls === "previdencia") ||
          (grupo === "conta_remunerada" && cls === "conta_remunerada");
        opt.hidden = !show;
        opt.disabled = !show;
        if (show && opt.value === assetSelect.value) currentValid = true;
      });
      if (!currentValid) assetSelect.value = "";
    }

    function syncVisibility() {
      const grupo = currentGrupo();
      filterAssetsByGrupo(grupo);
      const isNew = assetSelect && assetSelect.value === "__novo__";
      if (newAssetBox) newAssetBox.hidden = !isNew;

      const isBolsa = grupo === "bolsa";
      const isTesouro = grupo === "tesouro";
      const isRf = grupo === "renda_fixa";
      const isOptFi = grupo === "previdencia" || grupo === "conta_remunerada";
      const isFixedLike = isTesouro || isRf || isOptFi;

      setSectionEnabled("[data-inv-only='bolsa']", isBolsa);
      setSectionEnabled("[data-inv-only='fixed']", isFixedLike);
      setSectionEnabled("[data-inv-asset-only='bolsa']", isNew && isBolsa);
      setSectionEnabled("[data-inv-asset-only='tesouro-rf']", isNew && isFixedLike);
      setSectionEnabled("[data-inv-asset-only='renda_fixa']", isNew && (isRf || isOptFi));
      setSectionEnabled("[data-inv-asset-only='ticker']", isNew && isBolsa && (!classSelect || ["acao", "fii", "etf", "bdr", "cripto"].includes(classSelect.value)));

      form.querySelectorAll("[data-inv-optional-hint]").forEach((el) => {
        el.hidden = !isOptFi;
      });

      const instInput = form.querySelector("input[name='instituicao'][data-inv-default-inst]");
      if (instInput) {
        const defaultInst = instInput.getAttribute("data-inv-default-inst") || "";
        if (isOptFi && defaultInst && instInput.value === defaultInst && instInput.getAttribute("data-inv-inst-dirty") !== "1") {
          instInput.value = "";
        } else if (!isOptFi && defaultInst && !instInput.value && instInput.getAttribute("data-inv-inst-dirty") !== "1") {
          instInput.value = defaultInst;
        }
      }

      if (appliedLabel && tipoSelect) {
        appliedLabel.textContent = tipoSelect.value === "venda" ? "Valor resgatado (R$)" : "Valor aplicado (R$)";
      }
      if (isBolsa) recalcTotal();
    }

    function recalcTotal() {
      if (!qtyInput || !priceInput || !totalInput || !tipoSelect) return;
      const q = parseDecimalToScaled(qtyInput.value, 8);
      const p = parseDecimalToScaled(priceInput.value, 6);
      const c = parseDecimalToScaled(costsInput ? costsInput.value : "0", 2) || 0n;
      if (q === null || p === null || q <= 0n || p < 0n) {
        totalInput.value = "";
        return;
      }
      // q (1e8) * p (1e6) = 1e14 -> arredonda para centavos (1e2) dividindo por 1e12
      const grossCents = roundDiv(q * p, 1000000000000n);
      const totalCents = tipoSelect.value === "venda" ? grossCents - c : grossCents + c;
      totalInput.value = totalCents > 0n ? formatPlainDecimal(totalCents, 2) : "0,00";
    }

    grupoInputs.forEach((el) => el.addEventListener("change", syncVisibility));
    if (assetSelect) assetSelect.addEventListener("change", syncVisibility);
    if (classSelect) classSelect.addEventListener("change", syncVisibility);
    if (tipoSelect) {
      tipoSelect.addEventListener("change", () => {
        if (appliedLabel) {
          appliedLabel.textContent = tipoSelect.value === "venda" ? "Valor resgatado (R$)" : "Valor aplicado (R$)";
        }
        recalcTotal();
      });
    }
    [qtyInput, priceInput, costsInput].forEach((el) => {
      if (el) el.addEventListener("input", recalcTotal);
    });
    if (appliedInput && totalInput) {
      appliedInput.addEventListener("input", () => {
        if (currentGrupo() !== "bolsa") totalInput.value = appliedInput.value;
      });
    }
    const instInputDirty = form.querySelector("input[name='instituicao'][data-inv-default-inst]");
    if (instInputDirty) {
      instInputDirty.addEventListener("input", () => {
        instInputDirty.setAttribute("data-inv-inst-dirty", "1");
      });
    }

    // Lookup ticker name on blur (admin only; never leaks API key)
    if (tickerInput) {
      let lastTicker = "";
      tickerInput.addEventListener("blur", () => {
        const ticker = tickerInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!ticker || ticker.length < 4 || ticker === lastTicker) return;
        if (currentGrupo() !== "bolsa" || (assetSelect && assetSelect.value !== "__novo__")) return;
        lastTicker = ticker;
        if (lookupStatus) lookupStatus.textContent = "Buscando nome do ativo...";
        fetch(`/investimentos/buscar-ticker?ticker=${encodeURIComponent(ticker)}`, {
          credentials: "same-origin",
        })
          .then((res) => (res.ok ? res.json() : { ok: false }))
          .then((data) => {
            if (data && data.ativo_existente_id && assetSelect) {
              assetSelect.value = data.ativo_existente_id;
              syncVisibility();
              if (lookupStatus) lookupStatus.textContent = "Ativo já cadastrado: selecionado automaticamente.";
              return;
            }
            if (data && data.ok && data.nome && nameInput) {
              if (!nameInput.value.trim()) nameInput.value = data.nome;
              if (lookupStatus) lookupStatus.textContent = "Nome preenchido automaticamente.";
            } else if (lookupStatus) {
              lookupStatus.textContent = "não foi possível buscar o nome";
            }
          })
          .catch(() => {
            if (lookupStatus) lookupStatus.textContent = "não foi possível buscar o nome";
          });
      });
    }

    syncVisibility();
  });

  // --- Live total calculation and field toggle for edit movement forms ---
  document.querySelectorAll("[data-inv-edit-mov-form]").forEach((form) => {
    const tipoSel = form.querySelector("[data-inv-edit-tipo]");
    const qtyEl = form.querySelector("[data-inv-edit-qty]");
    const priceEl = form.querySelector("[data-inv-edit-price]");
    const costsEl = form.querySelector("[data-inv-edit-costs]");
    const totalEl = form.querySelector("[data-inv-edit-total]");
    const totalLabel = form.querySelector("[data-inv-edit-total-label]");
    const dateEl = form.querySelector("[data-inv-edit-date]");
    const dateLabel = form.querySelector("[data-inv-edit-date-label]");
    const dateHelp = form.querySelector("[data-inv-edit-date-help]");
    const todayIso = form.getAttribute("data-inv-today") || "";
    const isFixed = form.getAttribute("data-inv-is-fixed") === "1";

    function toggleEditSections(selector, show) {
      form.querySelectorAll(selector).forEach((el) => {
        el.hidden = !show;
        el.querySelectorAll("input, select, textarea").forEach((field) => {
          field.disabled = !show;
        });
      });
    }

    function syncEditType() {
      const isProv = tipoSel && tipoSel.value === "provento";
      toggleEditSections("[data-inv-edit-only='provento']", isProv);
      toggleEditSections("[data-inv-edit-only='trade']", !isFixed && !isProv);
      if (isProv) {
        const subtipoSel = form.querySelector("select[name='subtipo']");
        if (subtipoSel && !subtipoSel.value) subtipoSel.value = "rendimento";
      }
      if (totalEl) totalEl.readOnly = !isFixed && !isProv;
      if (totalLabel) {
        totalLabel.textContent = isProv ? "Valor líquido (R$)" : (isFixed ? "Valor (R$)" : "Valor total (R$)");
      }
      if (dateEl) {
        if (isProv) {
          dateEl.removeAttribute("max");
        } else if (todayIso) {
          dateEl.setAttribute("max", todayIso);
        }
      }
      if (dateLabel) dateLabel.textContent = isProv ? "Data do pagamento" : "Data";
      if (dateHelp) dateHelp.hidden = !isProv;
    }

    function recalc() {
      if (isFixed || !tipoSel || tipoSel.value === "provento" || !qtyEl || !priceEl || !totalEl) return;
      const q = parseDecimalToScaled(qtyEl.value, 8);
      const p = parseDecimalToScaled(priceEl.value, 6);
      const c = parseDecimalToScaled(costsEl ? costsEl.value : "0", 2) || 0n;
      if (q === null || p === null || q <= 0n || p < 0n) return;
      const grossCents = roundDiv(q * p, 1000000000000n);
      const totalCents = tipoSel.value === "venda" ? grossCents - c : grossCents + c;
      if (totalCents > 0n) totalEl.value = formatPlainDecimal(totalCents, 2);
    }

    [qtyEl, priceEl, costsEl].forEach((el) => {
      if (el) el.addEventListener("input", recalc);
    });
    if (tipoSel) {
      tipoSel.addEventListener("change", () => {
        syncEditType();
        recalc();
      });
    }
    syncEditType();
  });

  // --- Live preview for "Ajustar posição" forms ---
  document.querySelectorAll("[data-inv-adjust-form]").forEach((form) => {
    const isFixed = form.getAttribute("data-inv-is-fixed") === "1";
    const previewEl = form.querySelector("[data-inv-adjust-preview]");
    const qtyEl = form.querySelector("[data-inv-adjust-qty]");
    const pmEl = form.querySelector("[data-inv-adjust-pm]");
    const appliedEl = form.querySelector("[data-inv-adjust-applied]");

    function updatePreview() {
      if (!previewEl) return;
      if (isFixed) {
        const val = appliedEl ? parseDecimalToScaled(appliedEl.value, 2) : null;
        if (val === null || val < 0n) {
          previewEl.textContent = "Informe o valor aplicado atual para ver a prévia.";
          return;
        }
        previewEl.textContent = `Quantidade final ${formatQtyFromScaled(val * 1000000n)} · Preço médio R$ 1,00 · Custo ${formatScaledBrl(val, 2)}`;
        return;
      }
      const q = qtyEl ? parseDecimalToScaled(qtyEl.value, 8) : null;
      const pm = pmEl ? parseDecimalToScaled(pmEl.value, 6) : null;
      if (q === null || pm === null || q < 0n || pm < 0n) {
        previewEl.textContent = "Informe a quantidade atual e o preço médio atual para ver a prévia.";
        return;
      }
      const costCents = roundDiv(q * pm, 1000000000000n);
      previewEl.textContent = `Quantidade final ${formatQtyFromScaled(q)} · Preço médio ${formatPriceFromScaled(pm)} · Custo ${formatScaledBrl(costCents, 2)}`;
    }

    [qtyEl, pmEl, appliedEl].forEach((el) => {
      if (el) el.addEventListener("input", updatePreview);
    });
  });

  // --- Modal dialogs for "Ajustar posição" ---
  document.querySelectorAll("[data-inv-open-adjust]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-inv-open-adjust");
      const dialog = targetId ? document.getElementById(targetId) : null;
      if (!dialog) return;
      const menu = btn.closest("details.inv-actions-menu");
      if (menu) menu.open = false;
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    });
  });

  document.querySelectorAll("[data-inv-close-dialog]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dialog = btn.closest("dialog");
      if (!dialog) return;
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    });
  });

  document.querySelectorAll("dialog[data-inv-auto-open='1']").forEach((dialog) => {
    if (typeof dialog.showModal === "function") {
      try {
        dialog.removeAttribute("open");
        dialog.showModal();
      } catch (_err) {
        dialog.setAttribute("open", "");
      }
    }
  });

  // --- Quick actions: pré-preencher drawer de aporte/resgate ou rendimento ---
  document.querySelectorAll("[data-inv-quick-aporte]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const assetId = btn.getAttribute("data-inv-quick-aporte") || "";
      const form = document.querySelector("#inv-aporte-drawer [data-inv-aporte-form]");
      if (!form) return;
      const assetSelect = form.querySelector("[data-inv-asset-select]");
      if (assetSelect && assetId) {
        assetSelect.value = assetId;
        assetSelect.dispatchEvent(new Event("change"));
      }
    });
  });

  document.querySelectorAll("[data-inv-quick-rendimento]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const assetId = btn.getAttribute("data-inv-quick-rendimento") || "";
      const form = document.querySelector("#inv-provento-drawer form");
      if (!form) return;
      const assetSelect = form.querySelector("select[name='ativo_id']");
      const subtypeSelect = form.querySelector("select[name='subtipo']");
      if (assetSelect && assetId) assetSelect.value = assetId;
      if (subtypeSelect) subtypeSelect.value = "rendimento";
    });
  });

  // --- Auto-open drawer on validation errors ---
  document.querySelectorAll(".drawer[data-inv-auto-open='1']").forEach((drawer) => {
    const backdrop = document.querySelector(`[data-drawer-backdrop="${drawer.id}"]`);
    drawer.hidden = false;
    if (backdrop) backdrop.hidden = false;
    drawer.classList.add("is-open");
    document.body.style.overflow = "hidden";
  });

  // Fecha menu de ações ao abrir um drawer a partir dele
  document.querySelectorAll(".action-menu [data-drawer-open], .inv-actions-menu [data-drawer-open]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const menu = btn.closest("details");
      if (menu) menu.open = false;
    });
  });

  // --- Seletor de mês do DY na aba Bolsa ---
  document.querySelectorAll("[data-inv-dy-month-select]").forEach((select) => {
    select.addEventListener("change", () => {
      const form = select.closest("form");
      if (!form) return;
      if (typeof form.requestSubmit === "function") {
        form.requestSubmit();
      } else {
        form.submit();
      }
    });
  });

  // --- Confirm delete dialogs ---
  document.querySelectorAll("[data-confirm]").forEach((formEl) => {
    formEl.addEventListener("submit", (event) => {
      const message = formEl.getAttribute("data-confirm");
      if (message && !window.confirm(message)) {
        event.preventDefault();
      }
    });
  });

  // --- Dispensar avisos compactos (ex.: atualização de cotações) ---
  document.querySelectorAll("[data-dismiss-parent]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const parent = btn.parentElement;
      if (parent) parent.remove();
    });
  });
})();
