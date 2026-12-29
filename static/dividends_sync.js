(function () {
  const form = document.getElementById("dividends-sync-form");
  if (!form) return;

  const checkboxes = Array.from(form.querySelectorAll("[data-sync-checkbox]"));
  const counterEl = document.getElementById("sync-selected-count");
  const toggleExisting = document.getElementById("sync-toggle-existing");
  const existingRows = Array.from(form.querySelectorAll("tr[data-sync-existing='1']"));

  function updateCount() {
    if (!counterEl) return;
    const count = checkboxes.filter((cb) => cb.checked).length;
    counterEl.textContent = "Selecionados: " + count;
  }

  form.querySelectorAll("[data-sync-select]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-sync-select");
      checkboxes.forEach((cb) => {
        if (mode === "novos") {
          cb.checked = cb.getAttribute("data-sync-is-new") === "1";
        } else if (mode === "nenhum") {
          cb.checked = false;
        }
      });
      updateCount();
    });
  });

  checkboxes.forEach((cb) => cb.addEventListener("change", updateCount));

  function parseDecimal(raw) {
    const cleaned = String(raw || "").trim().replace(/\s+/g, "").replace(/\./g, "").replace(",", ".");
    const num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }

  function formatPlain(num) {
    return num.toFixed(2).replace(".", ",");
  }

  function formatBrl(num) {
    return "R$ " + num.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function recalcRow(qtyInput) {
    const key = qtyInput.getAttribute("data-row-key");
    if (!key) return;
    const qty = parseDecimal(qtyInput.value);
    const unit = Number(qtyInput.getAttribute("data-unit-value") || "0");
    if (qty === null || !Number.isFinite(unit) || unit <= 0) return;

    const subtypeSelect = form.querySelector(`select[name="subtipo__${key}"]`);
    const isJcp = subtypeSelect
      ? subtypeSelect.value === "jcp"
      : qtyInput.getAttribute("data-is-jcp") === "1";

    const bruto = Math.round(qty * unit * 100) / 100;
    const liquido = isJcp ? Math.round(bruto * 0.85 * 100) / 100 : bruto;
    const imposto = isJcp ? Math.round((bruto - liquido) * 100) / 100 : 0;

    const liqInput = form.querySelector(`input[name="valor_liquido__${key}"]`);
    const impInput = form.querySelector(`input[name="imposto__${key}"]`);
    const noteEl = form.querySelector(`[data-sync-jcp-note="${key}"]`);
    if (liqInput) liqInput.value = formatPlain(liquido);
    if (impInput) impInput.value = imposto.toFixed(2);
    if (noteEl) {
      if (isJcp && imposto > 0) {
        noteEl.textContent = `Bruto ${formatBrl(bruto)} − IR 15% ${formatBrl(imposto)}`;
        noteEl.hidden = false;
      } else {
        noteEl.textContent = "";
        noteEl.hidden = true;
      }
    }
  }

  form.querySelectorAll("[data-sync-qty]").forEach((qtyInput) => {
    qtyInput.addEventListener("input", () => recalcRow(qtyInput));
    const key = qtyInput.getAttribute("data-row-key");
    const subtypeSelect = key ? form.querySelector(`select[name="subtipo__${key}"]`) : null;
    if (subtypeSelect) {
      subtypeSelect.addEventListener("change", () => recalcRow(qtyInput));
    }
  });

  if (toggleExisting) {
    toggleExisting.addEventListener("change", () => {
      existingRows.forEach((row) => {
        row.hidden = !toggleExisting.checked;
      });
    });
  }

  updateCount();
})();
