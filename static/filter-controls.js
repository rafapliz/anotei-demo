(() => {
  const period = document.getElementById("periodo");
  const customFields = document.querySelectorAll(".custom-date-field input");
  if (!period) return;
  const form = period.closest("form");
  const viewSelect = form ? form.querySelector('select[name="visao"]') : null;
  const futureLabels = {
    proximo_mes: "Próximo mês",
    proximos_3_meses: "Próximos 3 meses",
  };
  const updateDateFields = () => {
    const show = period.value === "personalizado";
    customFields.forEach((field) => {
      field.closest("label").hidden = !show;
      field.required = show;
    });
  };
  const updateFuturePeriodOptions = () => {
    if (!viewSelect) return;
    const isCompetence = viewSelect.value === "compra";
    const onlyDueText = 'só para "Por vencimento da fatura"';
    Object.entries(futureLabels).forEach(([value, label]) => {
      const option = period.querySelector(`option[value="${value}"]`);
      if (!option) return;
      option.disabled = isCompetence;
      option.title = isCompetence ? onlyDueText : "";
      option.textContent = isCompetence
        ? `${label} (${onlyDueText})`
        : label;
    });
    if (isCompetence && futureLabels[period.value]) {
      period.value = "mes_atual";
    }
    updateDateFields();
  };
  period.addEventListener("change", updateDateFields);
  if (viewSelect) {
    viewSelect.addEventListener("change", updateFuturePeriodOptions);
    updateFuturePeriodOptions();
  } else {
    updateDateFields();
  }

  const invoiceCard = document.getElementById("fatura-cartao");
  const invoiceMonth = document.getElementById("fatura-mes");
  if (invoiceCard && invoiceMonth) {
    const syncInvoiceFields = () => {
      const hasCard = Boolean(invoiceCard.value);
      const hasMonth = Boolean(invoiceMonth.value);
      invoiceCard.required = hasMonth && !hasCard;
      invoiceMonth.required = hasCard && !hasMonth;
      invoiceCard.setCustomValidity(
        hasMonth && !hasCard ? "Selecione também o cartão da fatura." : ""
      );
      invoiceMonth.setCustomValidity(
        hasCard && !hasMonth ? "Selecione também o mês de vencimento." : ""
      );
    };
    invoiceCard.addEventListener("change", syncInvoiceFields);
    invoiceMonth.addEventListener("change", syncInvoiceFields);
    syncInvoiceFields();
  }
})();

(() => {
  document.querySelectorAll("[data-installment-edit-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-installment-edit-toggle");
      const details = targetId ? document.getElementById(targetId) : null;
      if (!details) return;
      details.open = !details.open;
      if (details.open) {
        const input = details.querySelector('input[name="descricao"]');
        if (input) input.focus();
      }
    });
  });
  document.querySelectorAll("[data-installment-edit-cancel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-installment-edit-cancel");
      const details = targetId ? document.getElementById(targetId) : null;
      if (details) details.open = false;
    });
  });
  document.querySelectorAll("form[data-confirm]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      const msg = form.getAttribute("data-confirm");
      if (msg && !window.confirm(msg)) {
        event.preventDefault();
      }
    });
  });
})();
