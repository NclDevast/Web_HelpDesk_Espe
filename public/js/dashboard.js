/* =========================================================
   HelpDesk ESPE - Dashboard con datos reales de MongoDB
   ========================================================= */
(function () {
  "use strict";

  const COLORS = HD.CHART_COLORS;
  const state = {
    periodo: "semana",
    dash: null,
    tickets: [],
    charts: {},
  };

  const $ = (selector, ctx) => (ctx || document).querySelector(selector);
  const $$ = (selector, ctx) => Array.from((ctx || document).querySelectorAll(selector));

  function setText(selector, value) {
    const el = $(selector);
    if (el) el.textContent = value;
  }

  function chartBox(canvas) {
    return canvas ? canvas.parentElement : null;
  }

  function toggleChartEmpty(canvas, message) {
    if (!canvas) return;
    const box = chartBox(canvas);
    let empty = box ? box.querySelector(".chart-empty") : null;
    if (!message) {
      canvas.hidden = false;
      if (empty) empty.remove();
      return;
    }
    canvas.hidden = true;
    if (!empty && box) {
      empty = document.createElement("div");
      empty.className = "chart-empty empty-state";
      box.appendChild(empty);
    }
    if (empty) {
      empty.innerHTML = `<i class="bi bi-bar-chart"></i><div>${HD.escapeHtml(message)}</div>`;
    }
  }

  function destroyChart(key) {
    if (state.charts[key]) {
      state.charts[key].destroy();
      delete state.charts[key];
    }
  }

  function formatPeriodLabel(label) {
    const week = /^(\d{4})-W(\d{2})$/.exec(label);
    if (week) return `Sem ${week[2]}`;
    const month = /^(\d{4})-(\d{2})$/.exec(label);
    if (month) {
      const date = new Date(Number(month[1]), Number(month[2]) - 1, 1);
      const text = new Intl.DateTimeFormat("es-EC", { month: "short", year: "2-digit" }).format(date);
      return text.replace(".", "");
    }
    return label;
  }

  const doughnutCenterText = {
    id: "doughnutCenterText",
    afterDraw(chart) {
      if (chart.config.type !== "doughnut" || !chart.chartArea) return;
      const total = (chart.data.datasets[0] && chart.data.datasets[0].data ? chart.data.datasets[0].data : []).reduce(
        (sum, value) => sum + Number(value || 0),
        0
      );
      const { ctx, chartArea } = chart;
      const x = (chartArea.left + chartArea.right) / 2;
      const y = (chartArea.top + chartArea.bottom) / 2;

      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.ink;
      ctx.font = '700 25px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(String(total), x, y - 8);
      ctx.fillStyle = COLORS.muted;
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText("TICKETS", x, y + 15);
      ctx.restore();
    },
  };

  function renderResumen(resumen) {
    if (!resumen) return;

    setText("#kpiTotal", String(resumen.total_tickets || 0));
    setText(
      "#kpiTotalHint",
      `${(Number(resumen.resueltos) || 0) + (Number(resumen.cerrados) || 0)} finalizados · ${resumen.sla_pendientes || 0} en atención`
    );

    setText("#kpiBacklog", String(resumen.backlog || 0));
    setText("#kpiBacklogHint", `${resumen.abiertos || 0} abiertos · ${resumen.en_proceso || 0} en proceso`);

    setText("#kpiSlaVencidos", String(resumen.vencidos || 0));
    setText("#kpiSlaVencidosHint", `${resumen.por_vencer || 0} por vencer`);

    const percent = Math.round(Number(resumen.porcentaje_cumplimiento_sla) || 0);
    setText("#kpiSlaCumplimiento", `${percent}%`);
    setText(
      "#kpiSlaCumplimientoHint",
      resumen.sla_evaluados
        ? `${resumen.sla_cumplidos || 0} de ${resumen.sla_evaluados} tickets evaluados`
        : "Sin tickets evaluados aún"
    );

    const card = $("#kpiSlaCumplimiento");
    const kpiCard = card ? card.closest(".kpi-card") : null;
    if (kpiCard) {
      let color = COLORS.green;
      let soft = "#e3fbee";
      if (percent < 50) {
        color = COLORS.red;
        soft = "#fbe9e9";
      } else if (percent < 80) {
        color = COLORS.amber;
        soft = "#fff3df";
      }
      kpiCard.style.setProperty("--kpi-color", color);
      kpiCard.style.setProperty("--kpi-soft", soft);
    }

    HD.renderSlaMini(resumen);
  }

  function renderEstadoChart(items) {
    const canvas = $("#chartEstado");
    if (!canvas) return;
    destroyChart("estado");

    const data = (items || []).filter((item) => Number(item.total) > 0);
    toggleChartEmpty(canvas, data.length ? "" : "Aún no hay tickets para mostrar.");
    if (!data.length) return;

    const total = data.reduce((sum, item) => sum + Number(item.total || 0), 0);
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      `Tickets por estado. Total ${total}: ${data.map((item) => `${item.label} ${item.total}`).join(", ")}.`
    );

    state.charts.estado = new Chart(canvas, {
      type: "doughnut",
      plugins: [doughnutCenterText],
      data: {
        labels: data.map((item) => item.label),
        datasets: [
          {
            data: data.map((item) => Number(item.total)),
            backgroundColor: data.map((item) => HD.ESTADO_CHART_COLORS[item.estado] || COLORS.closed),
            borderColor: COLORS.white,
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
                const sum = context.dataset.data.reduce((acc, value) => acc + Number(value || 0), 0) || 1;
                return ` ${context.label}: ${context.parsed} tickets (${Math.round((context.parsed / sum) * 100)}%)`;
              },
            },
          },
        },
      },
    });
  }

  function renderTecnicosChart(items) {
    const canvas = $("#chartTecnicos");
    if (!canvas) return;
    destroyChart("tecnicos");

    const data = (items || []).filter((item) => Number(item.total) > 0);
    toggleChartEmpty(canvas, data.length ? "" : "Aún no hay tickets asignados a técnicos.");
    if (!data.length) return;

    const resumen = data
      .map((item) => `${item.nombre}: ${item.resueltos} resueltos y ${item.abiertos} pendientes`)
      .join("; ");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `Carga por técnico. ${resumen}.`);

    state.charts.tecnicos = new Chart(canvas, {
      type: "bar",
      data: {
        labels: data.map((item) => item.nombre),
        _totals: data.map((item) => Number(item.total) || 0),
        datasets: [
          {
            label: "Resueltos / cerrados",
            data: data.map((item) => Number(item.resueltos) || 0),
            backgroundColor: COLORS.green,
            borderRadius: 4,
            borderSkipped: false,
            maxBarThickness: 26,
            stack: "carga",
          },
          {
            label: "Abiertos / en proceso",
            data: data.map((item) => Number(item.abiertos) || 0),
            backgroundColor: COLORS.lime,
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
                const index = items[0] ? items[0].dataIndex : -1;
                const total = index >= 0 ? items[0].chart.data._totals[index] : 0;
                return total ? `Total: ${total} tickets` : "";
              },
            },
          },
        },
        scales: {
          x: {
            stacked: true,
            beginAtZero: true,
            ticks: { precision: 0, color: COLORS.muted },
            grid: { color: COLORS.grid, drawTicks: false },
            border: { display: false },
          },
          y: {
            stacked: true,
            ticks: { color: COLORS.ink, font: { weight: "600" } },
            grid: { display: false },
            border: { display: false },
          },
        },
      },
    });
  }

  function buildSlaData(items) {
    const rows = items || [];
    const totals = rows.map((row) => Number(row.total) || 0);
    const cumplidos = rows.map((row) => Number(row.cumplidos) || 0);
    const incumplidos = rows.map((row) => Number(row.incumplidos) || 0);
    const percent = (values) =>
      values.map((value, index) => (totals[index] ? Number(((value / totals[index]) * 100).toFixed(1)) : 0));

    return {
      labels: rows.map((row) => formatPeriodLabel(String(row.periodo || ""))),
      _fullLabels: rows.map((row) => String(row.periodo || "")),
      _raw: [cumplidos, incumplidos],
      _totals: totals,
      datasets: [
        {
          label: "Cumplido",
          data: percent(cumplidos),
          backgroundColor: COLORS.green,
          borderRadius: 4,
          borderSkipped: false,
          maxBarThickness: 42,
          stack: "sla",
        },
        {
          label: "Incumplido",
          data: percent(incumplidos),
          backgroundColor: COLORS.red,
          borderRadius: 4,
          borderSkipped: false,
          maxBarThickness: 42,
          stack: "sla",
        },
      ],
    };
  }

  function updateSlaAria(data, periodo) {
    const canvas = $("#chartSla");
    if (!canvas) return;
    const resumen = data.labels
      .map((label, index) => {
        const total = data._totals[index];
        if (!total) return `${label}: sin tickets evaluados`;
        const cumplidos = data._raw[0][index];
        return `${label}: ${Math.round((cumplidos / total) * 100)}% cumplido (${cumplidos} de ${total})`;
      })
      .join("; ");
    const etiqueta = periodo === "semana" ? "semanal" : "mensual";
    canvas.setAttribute(
      "aria-label",
      `Cumplimiento SLA ${etiqueta}, gráfico de barras 100% apilado. ${resumen}.`
    );
  }

  function renderSlaChart(items, periodo) {
    const canvas = $("#chartSla");
    if (!canvas) return;
    destroyChart("sla");

    const rows = items || [];
    toggleChartEmpty(canvas, rows.length ? "" : "Aún no hay tickets resueltos para evaluar el SLA.");
    if (!rows.length) {
      canvas.setAttribute("aria-label", "Cumplimiento SLA sin datos disponibles.");
      return;
    }

    const data = buildSlaData(rows);
    canvas.setAttribute("role", "img");
    updateSlaAria(data, periodo);

    state.charts.sla = new Chart(canvas, {
      type: "bar",
      data: data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { position: "bottom" },
          tooltip: {
            callbacks: {
              title(items) {
                const index = items[0] ? items[0].dataIndex : 0;
                return data._fullLabels[index] || "";
              },
              label(context) {
                const raw = (context.chart.data._raw && context.chart.data._raw[context.datasetIndex][context.dataIndex]) || 0;
                const total = (context.chart.data._totals && context.chart.data._totals[context.dataIndex]) || 0;
                if (!total) return ` ${context.dataset.label}: sin tickets evaluados`;
                return ` ${context.dataset.label}: ${raw} de ${total} (${Math.round((raw / total) * 100)}%)`;
              },
              footer(items) {
                const total = items[0] && items[0].chart.data._totals ? items[0].chart.data._totals[items[0].dataIndex] : 0;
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
            ticks: { color: COLORS.muted, maxRotation: 0, autoSkip: false },
          },
          y: {
            stacked: true,
            beginAtZero: true,
            max: 100,
            ticks: {
              stepSize: 25,
              color: COLORS.muted,
              callback: (value) => `${value}%`,
            },
            grid: { color: COLORS.grid, drawTicks: false },
            border: { display: false },
          },
        },
      },
    });
  }

  function renderPriority(tickets) {
    const container = $("#priorityList");
    if (!container) return;

    const rank = { vencido: 0, por_vencer: 1, en_tiempo: 2, sin_sla: 3 };
    const items = (tickets || [])
      .filter((ticket) => ticket.estado === "abierto" || ticket.estado === "en_proceso")
      .sort((a, b) => {
        const ra = rank[HD.slaStateOf(a)] !== undefined ? rank[HD.slaStateOf(a)] : 9;
        const rb = rank[HD.slaStateOf(b)] !== undefined ? rank[HD.slaStateOf(b)] : 9;
        if (ra !== rb) return ra - rb;
        return new Date(b.fecha_creacion || 0) - new Date(a.fecha_creacion || 0);
      })
      .slice(0, 4);

    if (!items.length) {
      container.innerHTML = `<div class="empty-state py-4">
        <i class="bi bi-check2-circle"></i>
        <div>No hay tickets activos en este momento.</div>
      </div>`;
      return;
    }

    container.innerHTML = items
      .map((ticket) => {
        const stateSla = HD.slaStateOf(ticket);
        const isLast = items[items.length - 1] === ticket;
        return `
          <a href="ticket-detalle.html?id=${encodeURIComponent(ticket.id || "")}"
             class="list-group-item list-group-item-action d-flex align-items-start gap-3 py-3 border-0 ${isLast ? "" : "border-bottom"}">
            <span class="dot mt-2" style="background:${HD.slaColor(stateSla)};"></span>
            <div class="flex-grow-1 min-w-0">
              <div class="d-flex justify-content-between gap-2">
                <span class="fw-semibold text-truncate">${HD.escapeHtml(ticket.titulo || "Sin título")}</span>
                <span class="text-nowrap">${HD.badgeSla(stateSla)}</span>
              </div>
              <div class="d-flex flex-wrap gap-2 mt-1 align-items-center">
                <span class="asset-code">${HD.escapeHtml(ticket.activo_codigo || "—")}</span>
                ${HD.badgePrioridad(ticket.prioridad)}
                <span class="text-muted" style="font-size:.7rem;">${HD.escapeHtml(HD.deadlineText(ticket.fecha_limite_sla))}</span>
              </div>
            </div>
          </a>`;
      })
      .join("");
  }

  function renderRecent(tickets) {
    const body = $("#recentTicketsBody");
    if (!body) return;

    const items = (tickets || []).slice(0, 6);
    if (!items.length) {
      body.innerHTML = HD.emptyRow(5, "Aún no hay tickets registrados.", "bi-ticket-perforated");
      setText("#recentTicketsFooter", "Mostrando 0 tickets");
      return;
    }

    body.innerHTML = items
      .map((ticket) => `
        <tr class="row-link" data-href="ticket-detalle.html?id=${encodeURIComponent(ticket.id || "")}">
          <td>
            <div class="fw-semibold">${HD.escapeHtml(ticket.titulo || "Sin título")}</div>
            <span class="asset-code">${HD.escapeHtml(ticket.activo_codigo || "—")}</span>
          </td>
          <td>${HD.badgePrioridad(ticket.prioridad)}</td>
          <td>${HD.badgeEstado(ticket.estado)}</td>
          <td>${HD.badgeSla(HD.slaStateOf(ticket))}</td>
          <td class="text-muted">${HD.escapeHtml(ticket.tecnico_nombre || "Sin asignar")}</td>
        </tr>`)
      .join("");

    const total = tickets.length;
    setText("#recentTicketsFooter", `Mostrando ${items.length} de ${total} tickets`);
  }

  function renderAll(dash, ticketData) {
    renderResumen(dash.resumen);
    renderEstadoChart(dash.estado ? dash.estado.data : []);
    renderTecnicosChart(dash.tecnicos ? dash.tecnicos.data : []);
    renderSlaChart(dash.sla ? dash.sla.data : [], state.periodo);
    renderPriority(ticketData.tickets);
    renderRecent(ticketData.tickets);
  }

  function stampUpdated() {
    const time = new Intl.DateTimeFormat("es-EC", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
    setText("#dashUpdated", `Actualizado ${time}`);
  }

  async function load(periodo) {
    const refresh = $("#btnRefreshDashboard");
    HD.setButtonBusy(refresh, true, "Actualizando…");
    try {
      state.periodo = periodo || state.periodo;
      const [dash, ticketData] = await Promise.all([
        HD.get("dashboard.php", { reporte: "todos", periodo: state.periodo }),
        HD.get("tickets.php", { limit: 100 }),
      ]);
      state.dash = dash;
      state.tickets = ticketData.tickets || [];
      state.totalTickets = ticketData.total || state.tickets.length;
      renderAll(dash, { tickets: state.tickets, total: state.totalTickets });
      stampUpdated();
    } catch (error) {
      HD.toast(error.message || "No se pudo cargar el dashboard.", "danger");
    } finally {
      HD.setButtonBusy(refresh, false);
    }
  }

  function bindSlaPeriod() {
    $$("[data-sla-period]").forEach((button) => {
      button.addEventListener("click", async () => {
        const periodo = button.dataset.slaPeriod || "semana";
        if (periodo === state.periodo) return;
        $$("[data-sla-period]").forEach((item) => item.classList.remove("active"));
        button.classList.add("active");
        button.disabled = true;
        try {
          const data = await HD.get("dashboard.php", { reporte: "sla", periodo });
          state.periodo = periodo;
          renderSlaChart(data.sla ? data.sla.data : [], periodo);
        } catch (error) {
          HD.toast(error.message || "No se pudo cargar el reporte SLA.", "danger");
        } finally {
          button.disabled = false;
        }
      });
    });
  }

  function bindEvents() {
    bindSlaPeriod();

    const refresh = $("#btnRefreshDashboard");
    if (refresh) refresh.addEventListener("click", () => load(state.periodo));

    const search = $("#dashSearchForm");
    if (search) {
      search.addEventListener("submit", (event) => {
        event.preventDefault();
        const input = search.querySelector("input[type=search]");
        const q = input ? input.value.trim() : "";
        window.location.href = "tickets.html" + (q ? "?q=" + encodeURIComponent(q) : "");
      });
    }

    const recentBody = $("#recentTicketsBody");
    if (recentBody) {
      recentBody.addEventListener("click", (event) => {
        const row = event.target.closest("tr[data-href]");
        if (row) window.location.href = row.dataset.href;
      });
    }
  }

  function initChartsDefaults() {
    if (typeof Chart === "undefined") return;
    Chart.defaults.font.family = '"Segoe UI", system-ui, sans-serif';
    Chart.defaults.color = COLORS.muted;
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
  }

  function init() {
    initChartsDefaults();
    bindEvents();
    load(state.periodo);
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("#chartEstado")) return;
    HD.auth.ready.then(init).catch(() => {});
  });
})();
