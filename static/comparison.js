(() => {
  const dataNode = document.getElementById("comparison-chart-data");
  if (!dataNode || typeof Chart === "undefined") return;
  const data = JSON.parse(dataNode.textContent);
  const charts = [];
  const money = (value) => new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
  const palette = () => {
    const styles = getComputedStyle(document.documentElement);
    return {
      text: styles.getPropertyValue("--text-secondary").trim() || "#5c6a80",
      grid: styles.getPropertyValue("--outline").trim() || "#e2e8f2",
      primary: styles.getPropertyValue("--primary").trim() || "#3b5bfd",
      info: styles.getPropertyValue("--info").trim() || "#0284c7",
      income: styles.getPropertyValue("--positive-bright").trim() || "#16a34a",
      expense: styles.getPropertyValue("--negative-bright").trim() || "#e11d48",
      accent: styles.getPropertyValue("--accent").trim() || "#6d56f5",
    };
  };
  const hexToRgba = (color, alpha) => {
    const clean = color.replace("#", "").trim();
    if (/^[0-9a-f]{6}$/i.test(clean)) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return `rgba(59, 91, 253, ${alpha})`;
  };

  const bars = document.getElementById("comparison-bars");
  if (bars && Array.isArray(data.categorias) && data.categorias.length) {
    bars.parentElement.style.height = `${Math.max(
      280,
      Math.min(640, data.categorias.length * 36 + 70),
    )}px`;
    const colors = palette();
    charts.push(new Chart(bars, {
      type: "bar",
      data: {
        labels: data.categorias.map((row) => row.nome),
        datasets: [
          {
            label: "Mês principal",
            data: data.categorias.map((row) => Number(row.principal)),
            backgroundColor: colors.primary,
            borderRadius: 6,
          },
          {
            label: "Comparar com",
            data: data.categorias.map((row) => Number(row.comparacao)),
            backgroundColor: colors.info,
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: "y",
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { labels: { color: colors.text, usePointStyle: true } },
          tooltip: {
            callbacks: {
              label: (context) => `${context.dataset.label}: ${money(context.raw)}`,
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: colors.grid },
            ticks: { color: colors.text, callback: (value) => money(value) },
          },
          y: {
            grid: { display: false },
            ticks: { color: colors.text },
          },
        },
      },
    }));
  }

  const trend = document.getElementById("comparison-trend");
  if (trend) {
    const colors = palette();
    charts.push(new Chart(trend, {
      type: "line",
      data: {
        labels: data.evolucao.map((row) => row.mes),
        datasets: [
          {
            label: "Gastos",
            data: data.evolucao.map((row) => Number(row.gastos)),
            borderColor: colors.expense,
            backgroundColor: hexToRgba(colors.expense, 0.12),
            tension: 0.3,
          },
          {
            label: "Entradas",
            data: data.evolucao.map((row) => Number(row.entradas)),
            borderColor: colors.income,
            backgroundColor: hexToRgba(colors.income, 0.12),
            tension: 0.3,
          },
          {
            label: "Saldo",
            data: data.evolucao.map((row) => Number(row.saldo)),
            borderColor: colors.accent,
            backgroundColor: hexToRgba(colors.accent, 0.10),
            tension: 0.3,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { labels: { color: colors.text, usePointStyle: true } },
          tooltip: {
            callbacks: {
              label: (context) => `${context.dataset.label}: ${money(context.raw)}`,
            },
          },
        },
        scales: {
          x: {
            grid: { color: colors.grid },
            ticks: { color: colors.text },
          },
          y: {
            grid: { color: colors.grid },
            ticks: { color: colors.text, callback: (value) => money(value) },
          },
        },
      },
    }));
  }

  document.addEventListener("intranet-theme-change", () => {
    const colors = palette();
    charts.forEach((chart) => {
      if (chart.config.type === "bar") {
        if (chart.data.datasets[0]) chart.data.datasets[0].backgroundColor = colors.primary;
        if (chart.data.datasets[1]) chart.data.datasets[1].backgroundColor = colors.info;
      }
      if (chart.config.type === "line") {
        if (chart.data.datasets[0]) {
          chart.data.datasets[0].borderColor = colors.expense;
          chart.data.datasets[0].backgroundColor = hexToRgba(colors.expense, 0.12);
        }
        if (chart.data.datasets[1]) {
          chart.data.datasets[1].borderColor = colors.income;
          chart.data.datasets[1].backgroundColor = hexToRgba(colors.income, 0.12);
        }
        if (chart.data.datasets[2]) {
          chart.data.datasets[2].borderColor = colors.accent;
          chart.data.datasets[2].backgroundColor = hexToRgba(colors.accent, 0.10);
        }
      }
      if (chart.options.plugins?.legend?.labels) {
        chart.options.plugins.legend.labels.color = colors.text;
      }
      for (const axis of Object.values(chart.options.scales || {})) {
        if (axis.grid?.color) axis.grid.color = colors.grid;
        if (axis.ticks) axis.ticks.color = colors.text;
      }
      chart.update();
    });
  });
})();
