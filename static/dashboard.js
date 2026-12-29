(() => {
  const dataNode = document.getElementById("chart-data");
  if (!dataNode || typeof Chart === "undefined") return;
  const data = JSON.parse(dataNode.textContent);
  const palette = ["#3b5bfd", "#16a34a", "#f59e0b", "#7c3aed", "#0d9488", "#e11d48", "#0284c7", "#64748b"];
  const charts = [];
  const money = (value) => new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
  const chartColors = () => {
    const styles = getComputedStyle(document.documentElement);
    return {
      text: styles.getPropertyValue("--text-secondary").trim() || "#5c6a80",
      grid: styles.getPropertyValue("--outline").trim() || "#e2e8f2",
      surface: styles.getPropertyValue("--surface").trim() || "#ffffff",
      income: styles.getPropertyValue("--positive-bright").trim() || "#16a34a",
      expense: styles.getPropertyValue("--negative-bright").trim() || "#e11d48",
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
  const applyFilter = (key, value, multiple = false) => {
    const url = new URL(window.location.href);
    url.searchParams.delete("pagina");
    if (multiple) {
      const selected = url.searchParams.getAll(key);
      url.searchParams.delete(key);
      if (selected.includes(String(value))) {
        selected.filter((item) => item !== String(value)).forEach((item) => {
          url.searchParams.append(key, item);
        });
      } else {
        selected.concat(String(value)).forEach((item) => {
          url.searchParams.append(key, item);
        });
      }
    } else {
      url.searchParams.set(key, String(value));
    }
    window.location.assign(url.toString());
  };
  const makeBar = (id, rows, color, filterName, multiple = false) => {
    const canvas = document.getElementById(id);
    if (!canvas) return;
    const colors = chartColors();
    charts.push(new Chart(canvas, {
      type: "bar",
      data: {
        labels: rows.map((row) => row.nome),
        datasets: [{
          data: rows.map((row) => Number(row.total)),
          backgroundColor: color,
          borderRadius: 8,
          maxBarThickness: 36,
        }],
      },
      options: {
        indexAxis: "y",
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => money(context.raw) } },
        },
        onClick: (_event, elements) => {
          const index = elements[0]?.index;
          if (index !== undefined) {
            if (rows[index].href) {
              window.location.assign(rows[index].href);
            } else {
              applyFilter(filterName, rows[index].id, multiple);
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: colors.grid },
            ticks: { color: colors.text, callback: (value) => money(value) },
          },
          y: { grid: { display: false }, ticks: { color: colors.text } },
        },
      },
    }));
  };

  const dailyCanvas = document.getElementById("daily-chart");
  if (dailyCanvas && Array.isArray(data.evolucao) && data.evolucao.length) {
    const colors = chartColors();
    charts.push(new Chart(dailyCanvas, {
      type: "line",
      data: {
        labels: data.evolucao.map((row) => {
          const parts = row.data.split("-");
          return `${parts[2]}/${parts[1]}`;
        }),
        datasets: [
          {
            label: "Receitas",
            data: data.evolucao.map((row) => Number(row.entradas)),
            borderColor: colors.income,
            backgroundColor: hexToRgba(colors.income, 0.14),
            borderWidth: 2.4,
            pointRadius: 2.5,
            pointHoverRadius: 5,
            tension: 0.35,
            fill: true,
          },
          {
            label: "Despesas",
            data: data.evolucao.map((row) => Number(row.gastos)),
            borderColor: colors.expense,
            backgroundColor: hexToRgba(colors.expense, 0.12),
            borderWidth: 2.4,
            pointRadius: 2.5,
            pointHoverRadius: 5,
            tension: 0.35,
            fill: true,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            align: "end",
            labels: { color: colors.text, usePointStyle: true, boxWidth: 8, padding: 14 },
          },
          tooltip: {
            callbacks: {
              label: (context) => `${context.dataset.label}: ${money(context.raw)}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: colors.text, maxTicksLimit: 8 },
          },
          y: {
            beginAtZero: true,
            grid: { color: colors.grid },
            ticks: { color: colors.text, callback: (value) => money(value) },
          },
        },
      },
    }));
  }

  const donut = document.getElementById("expenses-category-chart");
  if (donut && Array.isArray(data.gastos_categoria) && data.gastos_categoria.length) {
    const colors = chartColors();
    charts.push(new Chart(donut, {
      type: "doughnut",
      data: {
        labels: data.gastos_categoria.map((row) => row.nome),
        datasets: [{
          data: data.gastos_categoria.map((row) => Number(row.total)),
          backgroundColor: data.gastos_categoria.map(
            (row, index) => row.cor || palette[index % palette.length]
          ),
          borderColor: colors.surface,
          borderWidth: 2,
          hoverOffset: 6,
        }],
      },
      options: {
        cutout: "68%",
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => `${context.label}: ${money(context.raw)}` } },
        },
        onClick: (_event, elements) => {
          const index = elements[0]?.index;
          if (index !== undefined) {
            const row = data.gastos_categoria[index];
            if (row?.href) {
              window.location.assign(row.href);
            } else {
              applyFilter("categoria", row.id, true);
            }
          }
        },
      },
    }));
  }

  makeBar("expenses-payment-chart", data.gastos_meio, "#3b5bfd", "meio_pagamento");
  makeBar("expenses-person-chart", data.gastos_pessoa, "#0284c7", "pessoa");
  makeBar("income-category-chart", data.entradas_categoria, "#16a34a", "categoria", true);

  document.addEventListener("intranet-theme-change", () => {
    const colors = chartColors();
    charts.forEach((chart) => {
      if (chart.config.type === "line") {
        if (chart.data.datasets[0]) {
          chart.data.datasets[0].borderColor = colors.income;
          chart.data.datasets[0].backgroundColor = hexToRgba(colors.income, 0.14);
        }
        if (chart.data.datasets[1]) {
          chart.data.datasets[1].borderColor = colors.expense;
          chart.data.datasets[1].backgroundColor = hexToRgba(colors.expense, 0.12);
        }
        if (chart.options.plugins?.legend?.labels) {
          chart.options.plugins.legend.labels.color = colors.text;
        }
      }
      if (chart.config.type === "doughnut" && chart.data.datasets[0]) {
        chart.data.datasets[0].borderColor = colors.surface;
      }
      if (chart.options.scales?.x) {
        chart.options.scales.x.grid.color = colors.grid;
        chart.options.scales.x.ticks.color = colors.text;
      }
      if (chart.options.scales?.y) {
        chart.options.scales.y.grid.color = colors.grid;
        chart.options.scales.y.ticks.color = colors.text;
      }
      chart.update();
    });
  });
})();
