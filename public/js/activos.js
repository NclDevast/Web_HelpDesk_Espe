/* =========================================================
   HelpDesk ESPE - Inventario de activos con API real y QR
   ========================================================= */
(function () {
  "use strict";

  const $ = (selector, ctx) => (ctx || document).querySelector(selector);
  const $$ = (selector, ctx) => Array.from((ctx || document).querySelectorAll(selector));

  const state = {
    all: [],
    filtered: [],
    ticketCounts: {},
    page: 1,
    limit: 10,
    filters: { q: "", tipo: "", estado: "" },
    editing: null,
    deleting: null,
    deleteForce: false,
    qrAsset: null,
    qrModal: null,
    activoModal: null,
    deleteModal: null,
  };

  function setText(selector, value) {
    const el = $(selector);
    if (el) el.textContent = value;
  }

  function showFormError(message) {
    const box = $("#activoFormError");
    if (!box) {
      HD.toast(message, "danger");
      return;
    }
    box.textContent = message;
    box.classList.remove("d-none");
  }

  function clearFormError() {
    const box = $("#activoFormError");
    if (box) {
      box.textContent = "";
      box.classList.add("d-none");
    }
  }

  function readFilters() {
    return {
      q: $("#filtroTexto") ? $("#filtroTexto").value.trim() : "",
      tipo: $("#filtroTipo") ? $("#filtroTipo").value : "",
      estado: $("#filtroEstado") ? $("#filtroEstado").value : "",
    };
  }

  function hasFilters() {
    return !!(state.filters.q || state.filters.tipo || state.filters.estado);
  }

  function ticketCount(code) {
    return state.ticketCounts[code] || 0;
  }

  function assetById(id) {
    return state.all.find((asset) => asset.id === id) || state.filtered.find((asset) => asset.id === id) || null;
  }

  function renderSummary() {
    const total = state.all.length;
    const operativos = state.all.filter((asset) => ["activo", "operativo"].includes(String(asset.estado || "").toLowerCase())).length;
    const mantenimiento = state.all.filter((asset) => String(asset.estado || "").toLowerCase() === "mantenimiento").length;

    setText("#assetTotal", String(total));
    setText("#assetOperativos", String(operativos));
    setText("#assetMantenimiento", String(mantenimiento));
    setText(
      "#activosSummaryText",
      `${total} activos registrados · cada equipo tiene su código QR único.`
    );
    setText(
      "#activosCount",
      hasFilters() ? `${state.filtered.length} de ${total} registros` : `${total} registros`
    );
  }

  function renderRows() {
    const body = $("#activosBody");
    if (!body) return;

    const start = (state.page - 1) * state.limit;
    const rows = state.filtered.slice(start, start + state.limit);
    if (!rows.length) {
      body.innerHTML = HD.emptyRow(7, "No se encontraron activos con los filtros aplicados.", "bi-search");
      return;
    }

    const admin = HD.auth.isAdmin();
    body.innerHTML = rows
      .map((asset) => {
        const count = ticketCount(asset.codigo);
        const ticketLabel = `${count} ${count === 1 ? "ticket" : "tickets"}`;
        const ticketClass = count ? "estado-abierto" : "estado-cerrado";
        const qrButton = `<button class="btn btn-sm btn-soft" type="button" title="Ver QR"
            data-action="qr" data-id="${HD.escapeHtml(asset.id || "")}"><i class="bi bi-qr-code"></i></button>`;
        const historyLink = `<a class="btn btn-sm btn-light border" href="tickets.html?q=${encodeURIComponent(asset.codigo || "")}"
            title="Ver tickets del activo"><i class="bi bi-clock-history"></i></a>`;
        const adminMenu = admin
          ? `<div class="dropdown">
              <button class="btn btn-sm btn-light border" type="button" data-bs-toggle="dropdown"
                      aria-expanded="false" aria-label="Acciones del activo"><i class="bi bi-three-dots" aria-hidden="true"></i></button>
              <ul class="dropdown-menu dropdown-menu-end shadow-sm">
                <li><button class="dropdown-item" type="button" data-action="edit" data-id="${HD.escapeHtml(asset.id || "")}"><i class="bi bi-pencil me-2"></i>Editar</button></li>
                <li><button class="dropdown-item" type="button" data-action="qr" data-id="${HD.escapeHtml(asset.id || "")}"><i class="bi bi-qr-code me-2"></i>Ver QR</button></li>
                <li><button class="dropdown-item" type="button" data-action="history" data-id="${HD.escapeHtml(asset.id || "")}"><i class="bi bi-clock-history me-2"></i>Historial</button></li>
                <li><hr class="dropdown-divider"></li>
                <li><button class="dropdown-item text-danger" type="button" data-action="delete" data-id="${HD.escapeHtml(asset.id || "")}"><i class="bi bi-trash me-2"></i>Eliminar</button></li>
              </ul>
            </div>`
          : historyLink;

        return `
          <tr>
            <td>
              <div class="d-flex align-items-center gap-2">
                <span class="avatar" style="background:#e6faee;color:#05c274;border-radius:10px;width:34px;height:34px;">
                  <i class="bi ${HD.assetIcon(asset.tipo)}"></i>
                </span>
                <div>
                  <span class="asset-code">${HD.escapeHtml(asset.codigo || "—")}</span>
                  <div class="text-muted" style="font-size:.7rem;">${HD.escapeHtml(asset.tipo || "Sin tipo")}</div>
                </div>
              </div>
            </td>
            <td>${HD.escapeHtml([asset.marca, asset.modelo].filter(Boolean).join(" / ") || "—")}</td>
            <td class="text-muted" style="font-size:.78rem;">${HD.escapeHtml(asset.serie || "—")}</td>
            <td>${HD.escapeHtml(asset.ubicacion || "—")}</td>
            <td>${HD.assetEstadoBadge(asset.estado)}</td>
            <td><a href="tickets.html?q=${encodeURIComponent(asset.codigo || "")}"
                   class="badge-soft ${ticketClass} text-decoration-none">${HD.escapeHtml(ticketLabel)}</a></td>
            <td class="text-end">
              <div class="d-inline-flex gap-1">
                ${qrButton}
                ${adminMenu}
              </div>
            </td>
          </tr>`;
      })
      .join("");
  }

  function renderPagination() {
    const nav = $("#activosPagination");
    if (!nav) return;

    const pages = Math.max(1, Math.ceil(state.filtered.length / state.limit));
    if (state.filtered.length <= state.limit) {
      nav.innerHTML = "";
      return;
    }

    const current = Math.min(Math.max(1, state.page), pages);
    const start = Math.max(1, Math.min(current - 2, pages - 4));
    const end = Math.min(pages, start + 4);
    const items = [];
    items.push(`<li class="page-item ${current <= 1 ? "disabled" : ""}"><button type="button" class="page-link" data-page="${current - 1}">Anterior</button></li>`);
    for (let page = start; page <= end; page += 1) {
      items.push(`<li class="page-item ${page === current ? "active" : ""}"><button type="button" class="page-link" data-page="${page}" ${page === current ? 'aria-current="page"' : ""}>${page}</button></li>`);
    }
    items.push(`<li class="page-item ${current >= pages ? "disabled" : ""}"><button type="button" class="page-link" data-page="${current + 1}">Siguiente</button></li>`);
    nav.innerHTML = `<ul class="pagination pagination-sm mb-0">${items.join("")}</ul>`;
  }

  function renderFooter() {
    const total = state.filtered.length;
    if (!total) {
      setText("#activosFooter", "Sin resultados");
      return;
    }
    const from = (state.page - 1) * state.limit + 1;
    const to = Math.min(state.page * state.limit, total);
    setText("#activosFooter", `Mostrando ${from}–${to} de ${total} activos`);
  }

  function render() {
    renderSummary();
    renderRows();
    renderPagination();
    renderFooter();
  }

  async function load() {
    const query = {};
    Object.keys(state.filters).forEach((key) => {
      if (state.filters[key]) query[key] = state.filters[key];
    });
    const filtered = hasFilters();

    try {
      const [list, allData, ticketData] = await Promise.all([
        HD.get("activos.php", filtered ? query : {}),
        filtered ? HD.get("activos.php") : Promise.resolve(null),
        HD.get("tickets.php", { limit: 500 }),
      ]);

      state.filtered = list.activos || [];
      state.all = allData ? (allData.activos || []) : state.filtered.slice();
      state.ticketCounts = {};
      (ticketData.tickets || []).forEach((ticket) => {
        const code = ticket.activo_codigo || "";
        if (!code) return;
        state.ticketCounts[code] = (state.ticketCounts[code] || 0) + 1;
      });

      const pages = Math.max(1, Math.ceil(state.filtered.length / state.limit));
      if (state.page > pages) state.page = pages;
      render();
    } catch (error) {
      HD.toast(error.message || "No se pudo cargar el inventario.", "danger");
      const body = $("#activosBody");
      if (body) body.innerHTML = HD.emptyRow(7, "No se pudo cargar la información.", "bi-wifi-off");
    }
  }

  function qrRelativePath(asset) {
    if (asset && asset.qr_path) return String(asset.qr_path).replace(/^public\//, "");
    return `uploads/qr/${(asset && asset.codigo) || "activo"}.png`;
  }

  function populateQrModal(asset) {
    if (!asset) return;
    state.qrAsset = asset;

    const image = $("#qrModalImage");
    const path = qrRelativePath(asset);
    const src = `${path}?v=${Date.now()}`;
    if (image) {
      image.src = src;
      image.alt = `Código QR del activo ${asset.codigo || ""}`;
    }
    setText("#qrModalCode", asset.codigo || "—");
    setText(
      "#qrModalMeta",
      [asset.tipo, [asset.marca, asset.modelo].filter(Boolean).join(" "), asset.ubicacion]
        .filter(Boolean)
        .join(" · ")
    );
    setText("#qrModalChip", `scan.html?codigo=${asset.codigo || ""}`);

    const link = $("#qrModalLink");
    if (link) {
      const extension = /\.svg$/i.test(path) ? ".svg" : ".png";
      link.href = path;
      link.setAttribute("download", `${asset.codigo || "activo"}${extension}`);
    }

    const button = $("#qrRegenerate");
    if (button) button.disabled = false;
  }

  function openQr(asset) {
    populateQrModal(asset);
    state.qrModal = state.qrModal || bootstrap.Modal.getOrCreateInstance($("#qrModal"));
    state.qrModal.show();
  }

  function suggestedCode() {
    const tipo = $("#activoTipo") ? $("#activoTipo").value : "";
    const prefixMap = {
      Laptop: "LAB",
      Desktop: "OFI",
      Proyector: "AULA",
      Impresora: "OFI",
      Switch: "RED",
    };
    const prefix = prefixMap[tipo] || "GEN";
    let number = state.all.length + 1;
    let code = "";
    do {
      code = `ACT-${prefix}-${String(number).padStart(3, "0")}`;
      number += 1;
    } while (state.all.some((asset) => asset.codigo === code));
    return code;
  }

  function openCreate() {
    const form = $("#activoForm");
    if (!form) return;
    form.reset();
    clearFormError();
    if ($("#activoId")) $("#activoId").value = "";
    if ($("#activoCodigo")) $("#activoCodigo").value = suggestedCode();
    if ($("#activoEstado")) $("#activoEstado").value = "activo";
    setText("#activoModalTitle", "Nuevo activo");
    state.editing = null;
    state.activoModal = state.activoModal || bootstrap.Modal.getOrCreateInstance($("#activoModal"));
    state.activoModal.show();
  }

  function openEdit(asset) {
    if (!asset) return;
    const form = $("#activoForm");
    if (!form) return;
    form.reset();
    clearFormError();
    state.editing = asset;
    if ($("#activoId")) $("#activoId").value = asset.id || "";
    if ($("#activoCodigo")) $("#activoCodigo").value = asset.codigo || "";
    if ($("#activoTipo")) $("#activoTipo").value = asset.tipo || "";
    if ($("#activoEstado")) $("#activoEstado").value = String(asset.estado || "activo").toLowerCase();
    if ($("#activoMarca")) $("#activoMarca").value = asset.marca || "";
    if ($("#activoModelo")) $("#activoModelo").value = asset.modelo || "";
    if ($("#activoSerie")) $("#activoSerie").value = asset.serie || "";
    if ($("#activoUbicacion")) $("#activoUbicacion").value = asset.ubicacion || "";
    setText("#activoModalTitle", "Editar activo");
    state.activoModal = state.activoModal || bootstrap.Modal.getOrCreateInstance($("#activoModal"));
    state.activoModal.show();
  }

  async function submitAsset(event) {
    event.preventDefault();
    clearFormError();

    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const body = {
      codigo: $("#activoCodigo") ? $("#activoCodigo").value.trim().toUpperCase() : "",
      tipo: $("#activoTipo") ? $("#activoTipo").value : "",
      marca: $("#activoMarca") ? $("#activoMarca").value.trim() : "",
      modelo: $("#activoModelo") ? $("#activoModelo").value.trim() : "",
      serie: $("#activoSerie") ? $("#activoSerie").value.trim() : "",
      ubicacion: $("#activoUbicacion") ? $("#activoUbicacion").value.trim() : "",
      estado: $("#activoEstado") ? $("#activoEstado").value : "activo",
    };

    if (!body.codigo || !body.tipo || !body.marca || !body.modelo || !body.ubicacion) {
      showFormError("Completa los campos obligatorios del activo.");
      return;
    }

    const editing = state.editing;
    const submit = $("#activoForm button[type=submit]");
    HD.setButtonBusy(submit, true, editing ? "Guardando…" : "Creando…");
    try {
      if (editing) {
        const data = await HD.patch("activos.php", body, { id: editing.id });
        if (state.activoModal) state.activoModal.hide();
        HD.toast("Activo actualizado.", "success");
        await load();
        const updated = data.activo || assetById(editing.id);
        if (updated) populateQrModal(updated);
      } else {
        const data = await HD.post("activos.php", body);
        if (state.activoModal) state.activoModal.hide();
        HD.toast(data.warning || "Activo creado con su código QR.", "success");
        await load();
        if (data.activo) openQr(data.activo);
      }
    } catch (error) {
      showFormError(error.message || "No se pudo guardar el activo.");
    } finally {
      HD.setButtonBusy(submit, false);
    }
  }

  function openDelete(asset) {
    if (!asset) return;
    state.deleting = asset;
    state.deleteForce = false;
    setText("#deleteAssetCode", asset.codigo || "—");
    const warning = $("#deleteWarning");
    if (warning) {
      warning.textContent = "";
      warning.classList.add("d-none");
    }
    const confirm = $("#deleteConfirm");
    if (confirm) {
      confirm.dataset.force = "0";
      confirm.innerHTML = '<i class="bi bi-trash me-1"></i> Eliminar';
    }
    state.deleteModal = state.deleteModal || bootstrap.Modal.getOrCreateInstance($("#deleteModal"));
    state.deleteModal.show();
  }

  async function confirmDelete() {
    const asset = state.deleting;
    if (!asset) return;
    const button = $("#deleteConfirm");
    HD.setButtonBusy(button, true, "Eliminando…");
    try {
      const query = { id: asset.id };
      if (state.deleteForce) query.force = "1";
      await HD.del("activos.php", query);
      if (state.deleteModal) state.deleteModal.hide();
      HD.toast("Activo eliminado.", "success");
      state.deleting = null;
      state.deleteForce = false;
      await load();
    } catch (error) {
      if (error.code === "ACTIVO_CON_TICKETS") {
        state.deleteForce = true;
        const count = error.details && error.details.tickets ? error.details.tickets : "";
        const warning = $("#deleteWarning");
        if (warning) {
          warning.textContent = `El activo tiene ${count} ticket(s) asociado(s). Si continúas, se eliminará de todos modos.`;
          warning.classList.remove("d-none");
        }
        button.dataset.force = "1";
        button.innerHTML = '<i class="bi bi-exclamation-triangle me-1"></i> Eliminar de todos modos';
      } else {
        HD.toast(error.message || "No se pudo eliminar el activo.", "danger");
      }
    } finally {
      HD.setButtonBusy(button, false);
      if (state.deleteForce) {
        button.innerHTML = '<i class="bi bi-exclamation-triangle me-1"></i> Eliminar de todos modos';
      }
    }
  }

  async function regenerateQr() {
    const asset = state.qrAsset;
    if (!asset) return;
    const button = $("#qrRegenerate");
    HD.setButtonBusy(button, true, "Regenerando…");
    try {
      const data = await HD.post("activos.php", {}, { action: "regenerar_qr", id: asset.id });
      const updated = data.activo || asset;
      state.all = state.all.map((item) => (item.id === updated.id ? updated : item));
      state.filtered = state.filtered.map((item) => (item.id === updated.id ? updated : item));
      populateQrModal(updated);
      render();
      HD.toast("Código QR regenerado.", "success");
    } catch (error) {
      HD.toast(error.message || "No se pudo regenerar el QR.", "danger");
    } finally {
      HD.setButtonBusy(button, false);
    }
  }

  function bindEvents() {
    const form = $("#activosFilterForm");
    if (form) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        state.filters = readFilters();
        state.page = 1;
        load();
      });
      form.addEventListener("reset", () => {
        window.setTimeout(() => {
          state.filters = { q: "", tipo: "", estado: "" };
          state.page = 1;
          if ($("#filtroTexto")) $("#filtroTexto").value = "";
          if ($("#filtroTipo")) $("#filtroTipo").value = "";
          if ($("#filtroEstado")) $("#filtroEstado").value = "";
          load();
        }, 0);
      });
    }

    const search = $("#assetsSearchForm");
    if (search) {
      search.addEventListener("submit", (event) => {
        event.preventDefault();
        const input = search.querySelector("input[type=search]");
        if ($("#filtroTexto")) $("#filtroTexto").value = input ? input.value : "";
        if (form) form.requestSubmit();
      });
    }

    const newButton = $("#btnNewAsset");
    if (newButton) newButton.addEventListener("click", openCreate);

    const assetForm = $("#activoForm");
    if (assetForm) assetForm.addEventListener("submit", submitAsset);

    const modal = $("#activoModal");
    if (modal) {
      modal.addEventListener("hidden.bs.modal", () => {
        state.editing = null;
        clearFormError();
      });
    }

    const deleteConfirm = $("#deleteConfirm");
    if (deleteConfirm) deleteConfirm.addEventListener("click", confirmDelete);

    const regenerate = $("#qrRegenerate");
    if (regenerate) regenerate.addEventListener("click", regenerateQr);

    const body = $("#activosBody");
    if (body) {
      body.addEventListener("click", (event) => {
        const action = event.target.closest("[data-action]");
        if (!action) return;
        const asset = assetById(action.dataset.id);
        if (!asset) return;
        switch (action.dataset.action) {
          case "qr": openQr(asset); break;
          case "edit": openEdit(asset); break;
          case "history":
            window.location.href = `tickets.html?q=${encodeURIComponent(asset.codigo || "")}`;
            break;
          case "delete": openDelete(asset); break;
          default: break;
        }
      });
    }

    const pagination = $("#activosPagination");
    if (pagination) {
      pagination.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-page]");
        if (!button || button.closest(".disabled")) return;
        const page = Number(button.dataset.page);
        if (!Number.isFinite(page) || page < 1) return;
        state.page = page;
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }

  async function init() {
    bindEvents();
    state.qrModal = $("#qrModal") ? bootstrap.Modal.getOrCreateInstance($("#qrModal")) : null;
    state.activoModal = $("#activoModal") ? bootstrap.Modal.getOrCreateInstance($("#activoModal")) : null;
    state.deleteModal = $("#deleteModal") ? bootstrap.Modal.getOrCreateInstance($("#deleteModal")) : null;
    await load();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("#activosBody")) return;
    HD.auth.ready.then(init).catch(() => {});
  });
})();
