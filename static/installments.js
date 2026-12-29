(() => {
  document.querySelectorAll(".action-menu [data-installment-edit-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const menu = btn.closest(".action-menu");
      if (menu) menu.open = false;
    });
  });

  const dataNode = document.getElementById("installments-chart-data");
  const canvas = document.getElementById("installments-upcoming-chart");
  if (!dataNode || !canvas || typeof Chart === "undefined") return;
  const payload = JSON.parse(dataNode.textContent);
  if (!Array.isArray(payload.labels) || !payload.labels.length || !Array.isArray(payload.datasets) || !payload.datasets.length) {
    return;
  }

  const money = (value) => new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);

  const chartColors = () => {
    const styles = getComputedStyle(document.documentElement);
    return {
      text: styles.getPropertyValue("--text-secondary").trim() || "#5c6a80",
      grid: styles.getPropertyValue("--outline").trim() || "#e2e8f2",
    };
  };

  const colors = chartColors();
  const chart = new Chart(canvas, {
    type: "bar",
    data: {
      labels: payload.labels,
      datasets: payload.datasets.map((ds) => ({
        label: ds.label,
        data: ds.data.map(Number),
        backgroundColor: ds.color,
        borderRadius: 6,
        maxBarThickness: 44,
      })),
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: { color: colors.text, usePointStyle: true, boxWidth: 8 },
        },
        tooltip: {
          callbacks: {
            label: (context) => `${context.dataset.label}: ${money(context.raw)}`,
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          grid: { display: false },
          ticks: { color: colors.text },
        },
        y: {
          stacked: true,
          beginAtZero: true,
          grid: { color: colors.grid },
          ticks: { color: colors.text, callback: (value) => money(value) },
        },
      },
    },
  });

  document.addEventListener("intranet-theme-change", () => {
    const next = chartColors();
    chart.options.plugins.legend.labels.color = next.text;
    chart.options.scales.x.ticks.color = next.text;
    chart.options.scales.y.grid.color = next.grid;
    chart.options.scales.y.ticks.color = next.text;
    chart.update();
  });
})();
