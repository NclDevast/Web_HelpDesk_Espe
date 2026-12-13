/* =========================================================
   HelpDesk ESPE - Interacciones de la MAQUETA (sin API)
   Todo lo dinámico aquí es de demostración visual.
   En la Fase 5 se reemplaza por llamadas reales a la API.
   ========================================================= */
(function () {
  "use strict";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  /* ---------- Navegación activa ---------- */
  const page = document.body.dataset.page || "";
  $$(".sidebar .nav-link").forEach((link) => {
    if (link.dataset.page === page) link.classList.add("active");
  });

  /* ---------- Toasts ---------- */
  function toast(message, variant = "primary") {
    let container = $("#toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container position-fixed bottom-0 end-0 p-3";
      container.style.zIndex = "1100";
      document.body.appendChild(container);
    }
    const icons = {
      primary: "bi-info-circle",
      success: "bi-check-circle",
      warning: "bi-exclamation-triangle",
      danger: "bi-x-circle",
    };
    const el = document.createElement("div");
    el.className = `toast align-items-center border-0 text-bg-${variant}`;
    el.setAttribute("role", "status");
    el.innerHTML = `
      <div class="d-flex">
        <div class="toast-body d-flex align-items-center gap-2">
          <i class="bi ${icons[variant] || icons.primary}"></i>
          <span class="mock-toast-text"></span>
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
      </div>`;
    el.querySelector(".mock-toast-text").textContent = message;
    container.appendChild(el);
    const t = new bootstrap.Toast(el, { delay: 3200 });
    el.addEventListener("hidden.bs.toast", () => el.remove());
    t.show();
  }
  window.hdToast = toast;

  /* ---------- Formularios de maqueta ---------- */
  $$("form[data-mock]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const message = form.dataset.mock || "Maqueta: esta acción se conectará a la API en la Fase 5.";
      toast(message, "primary");
      const modalEl = form.closest(".modal");
      if (modalEl) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
      }
    });
  });

  /* ---------- Login de maqueta ---------- */
  const loginForm = $("#mockLoginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const btn = loginForm.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Validando…';
      setTimeout(() => {
        window.location.href = "dashboard.html";
      }, 900);
    });
  }

  /* ---------- Mostrar/ocultar contraseña ---------- */
  $$("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = $(btn.dataset.togglePassword);
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      btn.innerHTML = showing ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>';
    });
  });

  /* ---------- Filtros de maqueta ---------- */
  $$("[data-mock-filter]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      toast("Filtros aplicados (demostración visual).", "primary");
    });
  });

  /* ---------- QR de activos ---------- */
  $$("[data-qr-code]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.qrCode;
      const tipo = btn.dataset.qrTipo || "";
      const ubicacion = btn.dataset.qrUbicacion || "";
      const img = $("#qrModalImage");
      const title = $("#qrModalCode");
      const meta = $("#qrModalMeta");
      const link = $("#qrModalLink");
      if (img) {
        img.src = `uploads/qr/${code}.png`;
        img.alt = `Código QR del activo ${code}`;
      }
      if (title) title.textContent = code;
      if (meta) meta.textContent = [tipo, ubicacion].filter(Boolean).join(" · ");
      if (link) {
        link.href = `uploads/qr/${code}.png`;
        link.setAttribute("download", `${code}.png`);
      }
    });
  });

  /* ---------- Escáner HID (maqueta) ---------- */
  const hidForm = $("#hidScanForm");
  if (hidForm) {
    hidForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = $("#hidScanInput");
      const code = (input.value || "").trim().toUpperCase();
      if (!code) {
        toast("Escanea o escribe un código de activo.", "warning");
        input.focus();
        return;
      }
      const panel = $("#hidScanResult");
      if (panel) {
        panel.classList.remove("d-none");
        $("#hidScanCode").textContent = code;
      }
      toast(`Activo ${code} detectado (demostración).`, "success");
      input.select();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "F2") {
        event.preventDefault();
        $("#hidScanInput")?.focus();
      }
    });
  }

  /* ---------- Página scan.html ---------- */
  const scanParams = new URLSearchParams(window.location.search);
  const codigoParam = (scanParams.get("codigo") || "").trim().toUpperCase();
  const manualInput = $("#scanManualInput");
  if (manualInput && codigoParam) manualInput.value = codigoParam;

  const scanResult = $("#scanResult");
  const scanStart = $("#scanStart");
  function showScannedAsset(code) {
    if (!code) {
      toast("Código vacío.", "warning");
      return;
    }
    const box = $("#scanAssetCode");
    if (box) box.textContent = code;
    scanResult?.classList.remove("d-none");
    scanStart?.classList.add("d-none");
    const url = new URL(window.location.href);
    url.searchParams.set("codigo", code);
    window.history.replaceState({}, "", url);
    toast(`Activo ${code} listo para reportar.`, "success");
  }
  window.hdShowScannedAsset = showScannedAsset;

  window.hdResetScan = function () {
    scanResult?.classList.add("d-none");
    scanStart?.classList.remove("d-none");
    const input = $("#scanManualInput");
    if (input) {
      input.value = "";
      input.focus();
    }
  };

  const manualForm = $("#scanManualForm");
  if (manualForm) {
    manualForm.addEventListener("submit", (event) => {
      event.preventDefault();
      showScannedAsset((manualInput.value || "").trim().toUpperCase());
    });
  }

  if (codigoParam && scanResult) {
    scanResult.classList.remove("d-none");
    scanStart?.classList.add("d-none");
    const box = $("#scanAssetCode");
    if (box) box.textContent = codigoParam;
  }

  /* ---------- Acciones de maqueta en detalle ---------- */
  $$("[data-mock-action]").forEach((btn) => {
    btn.addEventListener("click", () => toast(btn.dataset.mockAction, "primary"));
  });

  /* ---------- Paleta y datos de ejemplo para gráficos ---------- */
  const CHART_COLORS = {
    green: "#05c274",
    greenDark: "#047857",
    lime: "#bcfb89",
    cyan: "#85d5f6",
    teal: "#094542",
    ink: "#123b36",
    muted: "#5f7c76",
    grid: "#e8f4ed",
    red: "#d64545",
    white: "#ffffff",
  };

  const ESTADOS = [
    { label: "Abierto", value: 5, color: CHART_COLORS.cyan },
    { label: "En proceso", value: 4, color: CHART_COLORS.lime },
    { label: "Resuelto", value: 3, color: CHART_COLORS.green },
    { label: "Cerrado", value: 3, color: "#6b8f88" },
  ];

  const TECNICOS = [
    { label: "Admin Técnico", resueltos: 8, pendientes: 5 },
    { label: "Soporte N2", resueltos: 2, pendientes: 2 },
  ];

  const SLA_MUESTRA = {
    semana: {
      labels: ["2026-W46", "2026-W47", "2026-W48", "2026-W49", "2026-W50"],
      cumplidos: [0, 0, 1, 1, 2],
      incumplidos: [1, 1, 0, 1, 0],
    },
    mes: {
      labels: ["2026-10", "2026-11", "2026-12"],
      cumplidos: [0, 0, 3],
      incumplidos: [0, 2, 3],
    },
  };

  /* Dibuja el total en el centro de la dona, alineado al área real del gráfico. */
  const doughnutCenterText = {
    id: "doughnutCenterText",
    afterDraw(chart) {
      if (chart.config.type !== "doughnut" || !chart.chartArea) return;
      const total = (chart.data.datasets[0]?.data || []).reduce(
        (sum, value) => sum + Number(value || 0),
        0
      );
      const { ctx, chartArea } = chart;
      const x = (chartArea.left + chartArea.right) / 2;
      const y = (chartArea.top + chartArea.bottom) / 2;

      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = CHART_COLORS.ink;
      ctx.font = '700 25px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(String(total), x, y - 8);
      ctx.fillStyle = CHART_COLORS.muted;
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText("TICKETS", x, y + 15);
      ctx.restore();
    },
  };

  /* ---------- Selector de periodo SLA ---------- */
  const slaChartCanvas = $("#chartSla");
  $$("[data-sla-period]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$("[data-sla-period]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      if (slaChartCanvas && window.hdSlaChart) {
        const data = buildSlaData(btn.dataset.slaPeriod);
        window.hdSlaChart.data = data;
        window.hdSlaChart.update();
        updateSlaAria(data, btn.dataset.slaPeriod);
      }
    });
  });

  /* ---------- Gráficos (datos de ejemplo) ---------- */
  function buildSlaData(period) {
    const base = SLA_MUESTRA[period] || SLA_MUESTRA.semana;
    const totals = base.labels.map((_, i) => base.cumplidos[i] + base.incumplidos[i]);
    const toPercent = (values) =>
      values.map((value, i) => (totals[i] ? Number(((value / totals[i]) * 100).toFixed(1)) : 0));

    return {
      labels: base.labels,
      _raw: [base.cumplidos.slice(), base.incumplidos.slice()],
      _totals: totals,
      datasets: [
        {
          label: "Cumplido",
          data: toPercent(base.cumplidos),
          backgroundColor: CHART_COLORS.green,
          borderRadius: 4,
          borderSkipped: false,
          maxBarThickness: 42,
          stack: "sla",
        },
        {
          label: "Incumplido",
          data: toPercent(base.incumplidos),
          backgroundColor: CHART_COLORS.red,
          borderRadius: 4,
          borderSkipped: false,
          maxBarThickness: 42,
          stack: "sla",
        },
      ],
    };
  }

  function updateSlaAria(data, period) {
    if (!slaChartCanvas) return;
    const resumen = data.labels
      .map((label, i) => {
        const total = data._totals[i];
        if (!total) return `${label}: sin tickets evaluados`;
        const cumplido = data._raw[0][i];
        return `${label}: ${Math.round((cumplido / total) * 100)}% cumplido (${cumplido} de ${total})`;
      })
      .join("; ");
    const etiqueta = period === "semana" ? "semanal" : "mensual";
    slaChartCanvas.setAttribute(
      "aria-label",
      `Cumplimiento SLA ${etiqueta}, gráfico de barras 100% apilado. ${resumen}.`
    );
  }

  function initCharts() {
    if (typeof Chart === "undefined") return;

    Chart.defaults.font.family = '"Segoe UI", system-ui, sans-serif';
    Chart.defaults.color = CHART_COLORS.muted;
    Chart.defaults.font.size = 11;
    Chart.defaults.animation.duration = 450;
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.legend.labels.pointStyle = "circle";
    Chart.defaults.plugins.legend.labels.boxWidth = 8;
    Chart.defaults.plugins.legend.labels.boxHeight = 8;
    Chart.defaults.plugins.legend.labels.padding = 14;
    Chart.defaults.plugins.tooltip.backgroundColor = "rgba(9, 69, 66, 0.96)";
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    Chart.defaults.plugins.tooltip.titleFont = { weight: "600" };
    Chart.defaults.plugins.tooltip.bodySpacing = 6;

    const estadoCanvas = $("#chartEstado");
    if (estadoCanvas) {
      const totalEstado = ESTADOS.reduce((sum, item) => sum + item.value, 0);

      estadoCanvas.setAttribute("role", "img");
      estadoCanvas.setAttribute(
        "aria-label",
        `Tickets por estado. Total ${totalEstado}: ${ESTADOS.map((e) => `${e.label} ${e.value}`).join(", ")}.`
      );

      new Chart(estadoCanvas, {
        type: "doughnut",
        plugins: [doughnutCenterText],
        data: {
          labels: ESTADOS.map((item) => item.label),
          datasets: [
            {
              data: ESTADOS.map((item) => item.value),
              backgroundColor: ESTADOS.map((item) => item.color),
              borderColor: CHART_COLORS.white,
              borderWidth: 3,
              hoverOffset: 6,
              spacing: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "68%",
          layout: { padding: 4 },
          interaction: { mode: "nearest", intersect: true },
          plugins: {
            legend: { position: "bottom" },
            tooltip: {
              callbacks: {
                label(context) {
                  const total = context.dataset.data.reduce((sum, value) => sum + value, 0) || 1;
                  const pct = Math.round((context.parsed / total) * 100);
                  return ` ${context.label}: ${context.parsed} tickets (${pct}%)`;
                },
              },
            },
          },
        },
      });
    }

    const tecnicosCanvas = $("#chartTecnicos");
    if (tecnicosCanvas) {
      const resumen = TECNICOS.map(
        (t) => `${t.label}: ${t.resueltos} resueltos y ${t.pendientes} pendientes`
      ).join("; ");
      tecnicosCanvas.setAttribute("role", "img");
      tecnicosCanvas.setAttribute("aria-label", `Carga por técnico. ${resumen}.`);

      new Chart(tecnicosCanvas, {
        type: "bar",
        data: {
          labels: TECNICOS.map((t) => t.label),
          datasets: [
            {
              label: "Resueltos",
              data: TECNICOS.map((t) => t.resueltos),
              backgroundColor: CHART_COLORS.green,
              borderRadius: 4,
              borderSkipped: false,
              maxBarThickness: 26,
              stack: "carga",
            },
            {
              label: "Abiertos / en proceso",
              data: TECNICOS.map((t) => t.pendientes),
              backgroundColor: CHART_COLORS.lime,
              borderRadius: 4,
              borderSkipped: false,
              maxBarThickness: 26,
              stack: "carga",
            },
          ],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { position: "bottom" },
            tooltip: {
              callbacks: {
                label(context) {
                  return ` ${context.dataset.label}: ${context.parsed.x} tickets`;
                },
                footer(items) {
                  const tecnico = TECNICOS[items[0]?.dataIndex];
                  if (!tecnico) return "";
                  return `Total: ${tecnico.resueltos + tecnico.pendientes} tickets`;
                },
              },
            },
          },
          scales: {
            x: {
              stacked: true,
              beginAtZero: true,
              ticks: { precision: 0, color: CHART_COLORS.muted },
              grid: { color: CHART_COLORS.grid, drawTicks: false },
              border: { display: false },
            },
            y: {
              stacked: true,
              ticks: { color: CHART_COLORS.ink, font: { weight: "600" } },
              grid: { display: false },
              border: { display: false },
            },
          },
        },
      });
    }

    if (slaChartCanvas) {
      const datosIniciales = buildSlaData("semana");
      slaChartCanvas.setAttribute("role", "img");
      updateSlaAria(datosIniciales, "semana");

      window.hdSlaChart = new Chart(slaChartCanvas, {
        type: "bar",
        data: datosIniciales,
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { position: "bottom" },
            tooltip: {
              callbacks: {
                label(context) {
                  const raw = context.chart.data._raw?.[context.datasetIndex]?.[context.dataIndex] ?? 0;
                  const total = context.chart.data._totals?.[context.dataIndex] ?? 0;
                  if (!total) return ` ${context.dataset.label}: sin tickets evaluados`;
                  return ` ${context.dataset.label}: ${raw} de ${total} (${Math.round(
                    (raw / total) * 100
                  )}%)`;
                },
                footer(items) {
                  const total = items[0]?.chart.data._totals?.[items[0].dataIndex] ?? 0;
                  return total ? `Tickets evaluados: ${total}` : "";
                },
              },
            },
          },
          scales: {
            x: {
              stacked: true,
              grid: { display: false },
              border: { display: false },
              ticks: { color: CHART_COLORS.muted, maxRotation: 0, autoSkip: false },
            },
            y: {
              stacked: true,
              beginAtZero: true,
              max: 100,
              ticks: {
                stepSize: 25,
                color: CHART_COLORS.muted,
                callback: (value) => `${value}%`,
              },
              grid: { color: CHART_COLORS.grid, drawTicks: false },
              border: { display: false },
            },
          },
        },
      });
    }
  }

  initCharts();
})();
