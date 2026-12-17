/* =========================================================
   HelpDesk ESPE - Bandeja de tickets con API real
   ========================================================= */
(function () {
  "use strict";

  const $ = (selector, ctx) => (ctx || document).querySelector(selector);
  const $$ = (selector, ctx) => Array.from((ctx || document).querySelectorAll(selector));

  const state = {
    page: 1,
    limit: 10,
    total: 0,
    filters: { q: "", estado: "", prioridad: "", tecnico_id: "" },
    techs: [],
    assets: [],
    resumen: null,
    scanAsset: null,
    modal: null,
  };

  function setText(selector, value) {
    const el = $(selector);
    if (el) el.textContent = value;
  }

  function showError(message) {
    const box = $("#ticketFormError");
    if (!box) {
      HD.toast(message, "danger");
      return;
    }
    box.textContent = message;
    box.classList.remove("d-none");
  }

  function clearError() {
    const box = $("#ticketFormError");
    if (box) {
      box.textContent = "";
      box.classList.add("d-none");
    }
  }

  function readFilters() {
    return {
      q: ($("#filtroTexto") ? $("#filtroTexto").value.trim() : ""),
      estado: ($("#filtroEstado") ? $("#filtroEstado").value : ""),
      prioridad: ($("#filtroPrioridad") ? $("#filtroPrioridad").value : ""),
      tecnico_id: ($("#filtroTecnico") ? $("#filtroTecnico").value : ""),
    };
  }

  function syncFilterInputs() {
    if ($("#filtroTexto")) $("#filtroTexto").value = state.filters.q;
    if ($("#filtroEstado")) $("#filtroEstado").value = state.filters.estado;
    if ($("#filtroPrioridad")) $("#filtroPrioridad").value = state.filters.prioridad;
    if ($("#filtroTecnico")) $("#filtroTecnico").value = state.filters.tecnico_id;
  }

  function renderTabs(resumen) {
    if (!resumen) return;
    const counts = {
      "": resumen.total_tickets || 0,
      abierto: resumen.abiertos || 0,
      en_proceso: resumen.en_proceso || 0,
      resuelto: resumen.resueltos || 0,
      cerrado: resumen.cerrados || 0,
    };

    $$("[data-estado-filter]").forEach((button) => {
      const value = button.dataset.estadoFilter || "";
      const count = button.querySelector("[data-tab-count]");
      if (count) count.textContent = String(counts[value] || 0);
      const active = value === state.filters.estado;
      button.classList.toggle("btn-primary", active);
      button.classList.toggle("btn-light", !active);
      button.classList.toggle("border", !active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function renderRows(tickets) {
    const body = $("#ticketsBody");
    if (!body) return;

    if (!tickets.length) {
      body.innerHTML = HD.emptyRow(8, "No se encontraron tickets con los filtros aplicados.", "bi-search");
      return;
    }

    body.innerHTML = tickets
      .map((ticket) => `
        <tr class="row-link" data-href="ticket-detalle.html?id=${encodeURIComponent(ticket.id || "")}">
          <td>
            <div class="fw-semibold">${HD.escapeHtml(ticket.titulo || "Sin título")}</div>
            <span class="asset-code">${HD.escapeHtml(ticket.activo_codigo || "—")}</span>
          </td>
          <td class="text-muted">${HD.escapeHtml(ticket.reportante_nombre || "—")}</td>
          <td>${HD.badgePrioridad(ticket.prioridad)}</td>
          <td>${HD.badgeEstado(ticket.estado)}</td>
          <td>${HD.slaCell(ticket)}</td>
          <td class="text-muted">${HD.escapeHtml(ticket.tecnico_nombre || "Sin asignar")}</td>
          <td class="text-muted" style="font-size:.76rem;">${HD.escapeHtml(HD.timeAgo(ticket.fecha_creacion))}</td>
          <td class="text-end"><i class="bi bi-chevron-right text-muted"></i></td>
        </tr>`)
      .join("");
  }

  function renderPagination() {
    const nav = $("#ticketsPagination");
    if (!nav) return;

    const pages = Math.max(1, Math.ceil(state.total / state.limit));
    if (state.total <= state.limit) {
      nav.innerHTML = "";
      return;
    }

    const current = Math.min(Math.max(1, state.page), pages);
    const windowStart = Math.max(1, Math.min(current - 2, pages - 4));
    const windowEnd = Math.min(pages, windowStart + 4);
    const items = [];

    items.push(`<li class="page-item ${current <= 1 ? "disabled" : ""}">
      <button type="button" class="page-link" data-page="${current - 1}">Anterior</button>
    </li>`);

    for (let page = windowStart; page <= windowEnd; page += 1) {
      items.push(`<li class="page-item ${page === current ? "active" : ""}">
        <button type="button" class="page-link" data-page="${page}" ${page === current ? 'aria-current="page"' : ""}>${page}</button>
      </li>`);
    }

    items.push(`<li class="page-item ${current >= pages ? "disabled" : ""}">
      <button type="button" class="page-link" data-page="${current + 1}">Siguiente</button>
    </li>`);

    nav.innerHTML = `<ul class="pagination pagination-sm mb-0">${items.join("")}</ul>`;
  }

  function renderFooter() {
    if (!state.total) {
      setText("#ticketsFooter", "Sin resultados");
      return;
    }
    const from = (state.page - 1) * state.limit + 1;
    const to = Math.min(state.page * state.limit, state.total);
    setText("#ticketsFooter", `Mostrando ${from}–${to} de ${state.total} tickets`);
  }

  function renderSummary() {
    if (!state.resumen) return;
    setText(
      "#ticketsSummary",
      `${state.resumen.total_tickets || 0} tickets registrados · ${state.resumen.backlog || 0} pendientes de atención.`
    );
  }

  function currentQuery() {
    const query = {
      limit: state.limit,
      skip: (state.page - 1) * state.limit,
    };
    Object.keys(state.filters).forEach((key) => {
      if (state.filters[key]) query[key] = state.filters[key];
    });
    return query;
  }

  async function load() {
    try {
      const [list, resumen] = await Promise.all([
        HD.get("tickets.php", currentQuery()),
        HD.get("dashboard.php", { reporte: "resumen" }),
      ]);
      state.total = Number(list.total) || 0;
      state.resumen = resumen.resumen;
      renderTabs(state.resumen);
      renderRows(list.tickets || []);
      renderPagination();
      renderFooter();
      renderSummary();
      HD.renderSlaMini(state.resumen);
    } catch (error) {
      HD.toast(error.message || "No se pudo cargar la bandeja de tickets.", "danger");
      const body = $("#ticketsBody");
      if (body) body.innerHTML = HD.emptyRow(8, "No se pudo cargar la información.", "bi-wifi-off");
    }
  }

  function populateTechnicianFilters() {
    $$("#filtroTecnico, #ticketTecnico").forEach((select) => {
      if (!select) return;
      const isFilter = select.id === "filtroTecnico";
      const current = isFilter ? state.filters.tecnico_id : select.value;
      const options = [];
      options.push(`<option value="">${isFilter ? "Todos" : "Sin asignar"}</option>`);
      if (isFilter) options.push('<option value="sin_asignar">Sin asignar</option>');
      state.techs.forEach((tech) => {
        options.push(`<option value="${HD.escapeHtml(tech.id)}">${HD.escapeHtml(tech.nombre)}</option>`);
      });
      select.innerHTML = options.join("");
      if (current) select.value = current;
    });
  }

  function populateAssets() {
    const select = $("#ticketActivo");
    if (!select) return;
    const options = ['<option value="">Selecciona un equipo…</option>'];
    state.assets.forEach((asset) => {
      const detail = [asset.tipo, asset.marca, asset.modelo].filter(Boolean).join(" · ");
      options.push(
        `<option value="${HD.escapeHtml(asset.id)}" data-codigo="${HD.escapeHtml(asset.codigo)}">` +
        `${HD.escapeHtml(asset.codigo)} · ${HD.escapeHtml(detail)}</option>`
      );
    });
    select.innerHTML = options.join("");
  }

  function resetTicketForm() {
    const form = $("#ticketForm");
    if (form) form.reset();
    clearError();
  }

  function selectAssetInForm(asset) {
    const select = $("#ticketActivo");
    if (!select || !asset) return;
    if (!Array.from(select.options).some((option) => option.value === asset.id)) {
      const option = document.createElement("option");
      option.value = asset.id;
      option.textContent = `${asset.codigo} · ${asset.tipo || ""} ${asset.marca || ""}`.trim();
      select.appendChild(option);
    }
    select.value = asset.id;
  }

  function openTicketModal(asset) {
    const modalEl = $("#ticketModal");
    if (!modalEl) return;
    resetTicketForm();
    if (asset) selectAssetInForm(asset);
    const modal = state.modal || bootstrap.Modal.getOrCreateInstance(modalEl);
    state.modal = modal;
    modal.show();
  }

  async function submitTicket(event) {
    event.preventDefault();
    clearError();

    const assetId = $("#ticketActivo") ? $("#ticketActivo").value : "";
    const titulo = $("#ticketTitulo") ? $("#ticketTitulo").value.trim() : "";
    const descripcion = $("#ticketDescripcion") ? $("#ticketDescripcion").value.trim() : "";
    const prioridad = $("#ticketPrioridad") ? $("#ticketPrioridad").value : "";
    const tecnicoId = $("#ticketTecnico") ? $("#ticketTecnico").value : "";

    if (!assetId) return showError("Selecciona el activo afectado.");
    if (!titulo) return showError("Escribe un título para el ticket.");
    if (!descripcion) return showError("Describe la falla o solicitud.");
    if (!prioridad) return showError("Selecciona la prioridad.");

    const body = {
      activo_id: assetId,
      titulo: titulo,
      descripcion: descripcion,
      prioridad: prioridad,
    };
    if (HD.auth.isAdmin() && tecnicoId) body.tecnico_id = tecnicoId;

    const submit = $("#ticketForm button[type=submit]");
    HD.setButtonBusy(submit, true, "Creando…");
    try {
      const data = await HD.post("tickets.php", body);
      const ticket = data.ticket;
      if (state.modal) state.modal.hide();
      resetTicketForm();
      HD.toast("Ticket creado correctamente.", "success");
      if (ticket && ticket.id) {
        window.setTimeout(() => {
          window.location.href = `ticket-detalle.html?id=${encodeURIComponent(ticket.id)}`;
        }, 550);
      }
    } catch (error) {
      showError(error.message || "No se pudo crear el ticket.");
    } finally {
      HD.setButtonBusy(submit, false);
    }
  }

  function renderScanResult(data) {
    const panel = $("#hidScanResult");
    if (!panel) return;
    const asset = data.activo || {};
    const history = data.historial || [];

    state.scanAsset = asset;
    panel.classList.remove("d-none");
    setText("#hidScanCode", asset.codigo || "—");
    const badge = $("#hidScanBadge");
    if (badge) badge.innerHTML = HD.assetEstadoBadge(asset.estado);
    setText(
      "#hidScanMeta",
      [asset.tipo, [asset.marca, asset.modelo].filter(Boolean).join(" "), asset.ubicacion]
        .filter(Boolean)
        .join(" · ")
    );
    setText("#hidScanPrev", `${history.length} ${history.length === 1 ? "ticket previo" : "tickets previos"}`);

    const button = $("#hidReportBtn");
    if (button) button.disabled = false;
  }

  async function lookupAsset(code) {
    const normalized = String(code || "").trim().toUpperCase();
    if (!normalized) {
      HD.toast("Escanea o escribe un código de activo.", "warning");
      return;
    }
    const input = $("#hidScanInput");
    if (input) input.disabled = true;
    try {
      const data = await HD.get("activos.php", { codigo: normalized });
      renderScanResult(data);
      HD.toast(`Activo ${normalized} identificado.`, "success");
      if (input) input.select();
    } catch (error) {
      const panel = $("#hidScanResult");
      if (panel) panel.classList.add("d-none");
      state.scanAsset = null;
      HD.toast(error.message || "No se encontró el activo.", "warning");
    } finally {
      if (input) input.disabled = false;
    }
  }

  function bindEvents() {
    const filterForm = $("#ticketsFilterForm");
    if (filterForm) {
      filterForm.addEventListener("submit", (event) => {
        event.preventDefault();
        state.filters = readFilters();
        state.page = 1;
        load();
      });
      filterForm.addEventListener("reset", () => {
        window.setTimeout(() => {
          state.filters = { q: "", estado: "", prioridad: "", tecnico_id: "" };
          state.page = 1;
          syncFilterInputs();
          load();
        }, 0);
      });
    }

    const tabs = $("#ticketTabs");
    if (tabs) {
      tabs.addEventListener("click", (event) => {
        const button = event.target.closest("[data-estado-filter]");
        if (button) {
          state.filters.estado = button.dataset.estadoFilter || "";
          state.page = 1;
          syncFilterInputs();
          load();
        }
      });
    }

    const pagination = $("#ticketsPagination");
    if (pagination) {
      pagination.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-page]");
        if (!button || button.closest(".disabled")) return;
        const page = Number(button.dataset.page);
        if (!Number.isFinite(page) || page < 1) return;
        state.page = page;
        load();
      });
    }

    const rows = $("#ticketsBody");
    if (rows) {
      rows.addEventListener("click", (event) => {
        const row = event.target.closest("tr[data-href]");
        if (row) window.location.href = row.dataset.href;
      });
    }

    const topSearch = $("#ticketsSearchForm");
    if (topSearch) {
      topSearch.addEventListener("submit", (event) => {
        event.preventDefault();
        const input = topSearch.querySelector("input[type=search]");
        if ($("#filtroTexto")) $("#filtroTexto").value = input ? input.value : "";
        if (filterForm) filterForm.requestSubmit();
      });
    }

    const hidForm = $("#hidScanForm");
    if (hidForm) {
      hidForm.addEventListener("submit", (event) => {
        event.preventDefault();
        lookupAsset($("#hidScanInput") ? $("#hidScanInput").value : "");
      });
      document.addEventListener("keydown", (event) => {
        if (event.key === "F2") {
          event.preventDefault();
          if ($("#hidScanInput")) $("#hidScanInput").focus();
        }
      });
    }

    const reportButton = $("#hidReportBtn");
    if (reportButton) {
      reportButton.addEventListener("click", () => openTicketModal(state.scanAsset));
    }

    const newButton = $("#btnNewTicket");
    if (newButton) {
      newButton.addEventListener("click", (event) => {
        event.preventDefault();
        openTicketModal(null);
      });
    }

    const form = $("#ticketForm");
    if (form) form.addEventListener("submit", submitTicket);

    const modalEl = $("#ticketModal");
    if (modalEl) {
      modalEl.addEventListener("hidden.bs.modal", resetTicketForm);
      modalEl.addEventListener("show.bs.modal", (event) => {
        const source = event.relatedTarget;
        if (source && source.id === "hidReportBtn" && state.scanAsset) {
          selectAssetInForm(state.scanAsset);
        }
      });
    }
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    state.filters.q = params.get("q") || params.get("activo_codigo") || "";
    state.filters.estado = params.get("estado") || "";
    state.filters.prioridad = params.get("prioridad") || "";
    if (!["", "abierto", "en_proceso", "resuelto", "cerrado"].includes(state.filters.estado)) {
      state.filters.estado = "";
    }
    if (!["", "critica", "alta", "media", "baja"].includes(state.filters.prioridad)) {
      state.filters.prioridad = "";
    }

    bindEvents();
    syncFilterInputs();

    state.modal = $("#ticketModal") ? bootstrap.Modal.getOrCreateInstance($("#ticketModal")) : null;

    try {
      const [techs, assets] = await Promise.all([
        HD.loadTechnicians(),
        HD.get("activos.php"),
      ]);
      state.techs = techs;
      state.assets = assets.activos || [];
      populateTechnicianFilters();
      populateAssets();
    } catch (error) {
      HD.toast(error.message || "No se pudieron cargar los catálogos.", "warning");
    }

    load();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("#ticketsBody")) return;
    HD.auth.ready.then(init).catch(() => {});
  });
})();
