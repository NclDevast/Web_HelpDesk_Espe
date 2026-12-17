/* =========================================================
   HelpDesk ESPE - Detalle de ticket, SLA, comentarios y gestión
   ========================================================= */
(function () {
  "use strict";

  const $ = (selector, ctx) => (ctx || document).querySelector(selector);
  const $$ = (selector, ctx) => Array.from((ctx || document).querySelectorAll(selector));

  const state = {
    id: "",
    ticket: null,
    asset: null,
    historial: [],
    techs: [],
  };

  function setText(selector, value) {
    const el = $(selector);
    if (el) el.textContent = value;
  }

  function setHtml(selector, value) {
    const el = $(selector);
    if (el) el.innerHTML = value;
  }

  function showError(message) {
    const box = $("#detailError");
    if (box) {
      box.textContent = message;
      box.classList.remove("d-none");
    }
    const main = $("#detailMain");
    if (main) main.classList.add("d-none");
  }

  function shortId(ticket) {
    if (!ticket || !ticket.id) return "—";
    return `#${String(ticket.id).slice(-6).toUpperCase()}`;
  }

  function renderHead(ticket) {
    setText("#ticketCrumb", `Ticket ${shortId(ticket)}`);
    setText("#ticketTitle", ticket.titulo || "Sin título");
    setHtml(
      "#ticketBadges",
      [HD.badgeEstado(ticket.estado), HD.badgePrioridad(ticket.prioridad, true), HD.badgeSla(HD.slaStateOf(ticket))].join(" ")
    );
    setHtml(
      "#ticketMeta",
      `Reportado por <strong>${HD.escapeHtml(ticket.reportante_nombre || "—")}</strong> · ` +
      `${HD.escapeHtml(HD.timeAgo(ticket.fecha_creacion))} · ${HD.escapeHtml(ticket.activo_ubicacion || "Sin ubicación")}`
    );
    document.title = `HelpDesk ESPE · Ticket ${shortId(ticket)}`;
  }

  function renderFacts(ticket) {
    const assetLink = $("#ticketAssetCode");
    if (assetLink) {
      assetLink.textContent = ticket.activo_codigo || "—";
      assetLink.href = `tickets.html?q=${encodeURIComponent(ticket.activo_codigo || "")}`;
    }
    setText("#ticketAssetMeta", [ticket.activo_tipo, ticket.activo_ubicacion].filter(Boolean).join(" · ") || "—");
    setText("#ticketLocation", ticket.activo_ubicacion || "—");
    setText("#ticketLocationSub", ticket.activo_tipo ? `Activo: ${ticket.activo_tipo}` : "Sin ubicación registrada");
    setText("#ticketTecnico", ticket.tecnico_nombre || "Sin asignar");
    setText("#ticketTecnicoSub", ticket.tecnico_nombre ? "Responsable de la atención" : "Pendiente de toma");
    setText(
      "#ticketPrioridadSla",
      `${HD.PRIORIDADES[ticket.prioridad] || ticket.prioridad || "—"} · ${ticket.sla_horas || 0} h`
    );
    setText("#ticketSlaLimit", `Límite: ${HD.formatDate(ticket.fecha_limite_sla)}`);
  }

  function renderSlaBanner(ticket) {
    const banner = $("#ticketSlaBanner");
    const title = $("#slaBannerTitle");
    const status = $("#slaBannerStatus");
    const bar = $("#slaBannerBar");
    if (!banner || !bar) return;

    const stateSla = HD.slaStateOf(ticket);
    const remaining = Number(ticket.sla ? ticket.sla.porcentaje_restante : 100);
    const elapsed = Number.isFinite(remaining) ? Math.max(0, Math.min(100, 100 - remaining)) : 100;

    let width = elapsed;
    let cls = "";
    let bannerClass = "";
    let statusClass = "text-success";
    let titleText = "Dentro del tiempo de atención";
    let statusText = HD.deadlineText(ticket.fecha_limite_sla);

    if (stateSla === "vencido") {
      width = 100;
      cls = "danger";
      bannerClass = "sla-danger";
      statusClass = "text-danger";
      titleText = "Tiempo de atención agotado";
      statusText = HD.deadlineText(ticket.fecha_limite_sla);
    } else if (stateSla === "por_vencer") {
      cls = "warn";
      bannerClass = "sla-warn";
      statusClass = "text-warning-emphasis";
      titleText = "SLA próximo a vencer";
      statusText = HD.deadlineText(ticket.fecha_limite_sla);
    } else if (stateSla === "cumplido") {
      width = 100;
      titleText = "SLA cumplido";
      statusText = "Resuelto dentro del plazo";
    } else if (stateSla === "incumplido") {
      width = 100;
      cls = "danger";
      bannerClass = "sla-danger";
      statusClass = "text-danger";
      titleText = "SLA incumplido";
      statusText = "Resuelto fuera del plazo";
    } else if (stateSla === "sin_sla") {
      width = 0;
      titleText = "Sin SLA definido";
      statusText = "—";
      statusClass = "text-muted";
    }

    banner.classList.remove("sla-warn", "sla-danger");
    if (bannerClass) banner.classList.add(bannerClass);
    if (title) title.textContent = titleText;
    if (status) {
      status.className = `fw-semibold ${statusClass}`;
      status.style.fontSize = ".78rem";
      status.textContent = statusText;
    }
    bar.className = `progress-bar progress-bar-sla ${cls}`;
    bar.style.width = `${width}%`;

    setText("#slaCreated", `Creado: ${HD.formatDate(ticket.fecha_creacion)}`);
    setText("#slaLimit", `Límite SLA: ${HD.formatDate(ticket.fecha_limite_sla)}`);
  }

  function renderComments(ticket) {
    const comments = ticket.comentarios || [];
    const container = $("#ticketTimeline");
    if (!container) return;

    setText(
      "#ticketCommentsCount",
      `${comments.length} ${comments.length === 1 ? "comentario" : "comentarios"}`
    );

    if (!comments.length) {
      container.innerHTML = `<div class="empty-state py-4">
        <i class="bi bi-chat-left-text"></i>
        <div>Este ticket aún no tiene comentarios.</div>
      </div>`;
      return;
    }

    container.innerHTML = comments
      .map((comment) => {
        const message = String(comment.mensaje || "");
        const system = /^(Estado cambiado|Ticket asignado)/i.test(message);
        const roleClass = comment.rol === "admin_tecnico" ? "estado-abierto" : "estado-cerrado";
        const roleBadge = comment.rol
          ? `<span class="badge-soft ${roleClass} ms-1" style="font-size:.6rem;">${HD.escapeHtml(HD.roleLabel(comment.rol))}</span>`
          : "";
        return `
          <div class="timeline-item ${system ? "is-system" : ""}">
            <div class="d-flex justify-content-between gap-2">
              <span class="fw-semibold" style="font-size:.83rem;">
                ${HD.escapeHtml(comment.autor_nombre || "Sistema")}${roleBadge}
              </span>
              <span class="tl-meta" title="${HD.escapeHtml(HD.formatDate(comment.fecha))}">${HD.escapeHtml(HD.timeAgo(comment.fecha))}</span>
            </div>
            <div class="tl-body ${system ? "text-muted" : ""}">${HD.escapeHtml(message).replace(/\n/g, "<br>")}</div>
          </div>`;
      })
      .join("");
  }

  function renderManagement(ticket) {
    const select = $("#cambioEstado");
    if (select) select.value = ticket.estado || "abierto";

    const techSelect = $("#asignarTecnico");
    if (techSelect) {
      HD.fillTechnicianSelect(techSelect, state.techs, {
        selected: ticket.tecnico_id || "",
        emptyLabel: "Sin asignar",
        keepUnknown: true,
        unknownLabel: ticket.tecnico_nombre || "Técnico actual",
      });
    }

    const primary = $("#ticketPrimaryAction");
    if (primary) {
      const actions = {
        abierto: { next: "en_proceso", label: "Tomar ticket", icon: "bi-play-circle" },
        en_proceso: { next: "resuelto", label: "Marcar resuelto", icon: "bi-check2-circle" },
        resuelto: { next: "cerrado", label: "Cerrar ticket", icon: "bi-lock" },
      };
      const action = actions[ticket.estado];
      if (!HD.auth.isAdmin() || !action) {
        primary.hidden = true;
        primary.onclick = null;
      } else {
        primary.hidden = false;
        primary.innerHTML = `<i class="bi ${action.icon} me-1"></i> ${action.label}`;
        primary.onclick = () => changeEstado(action.next);
      }
    }
  }

  function renderAssetCard(ticket) {
    const asset = state.asset;
    const image = $("#assetQrImage");
    if (asset) {
      const path = asset.qr_path ? String(asset.qr_path).replace(/^public\//, "") : `uploads/qr/${asset.codigo}.png`;
      if (image) {
        image.src = `${path}?v=${Date.now()}`;
        image.alt = `QR del activo ${asset.codigo || ""}`;
        image.classList.remove("d-none");
      }
      setText("#assetCode", asset.codigo || "—");
      setText("#assetType", [asset.tipo, [asset.marca, asset.modelo].filter(Boolean).join(" ")].filter(Boolean).join(" · ") || "—");
      setText("#assetLocation", asset.ubicacion || "—");
      setText("#assetSerie", asset.serie || "—");
      setHtml("#assetEstadoBadge", HD.assetEstadoBadge(asset.estado));
    } else {
      if (image) image.classList.add("d-none");
      setText("#assetCode", ticket.activo_codigo || "—");
      setText("#assetType", ticket.activo_tipo || "No disponible");
      setText("#assetLocation", ticket.activo_ubicacion || "—");
      setText("#assetSerie", "—");
      setHtml("#assetEstadoBadge", "");
    }

    const history = $("#assetHistoryLink");
    if (history) {
      const count = state.historial.length;
      history.href = `tickets.html?q=${encodeURIComponent(ticket.activo_codigo || "")}`;
      history.innerHTML = `<i class="bi bi-clock-history me-1"></i> Ver historial del activo (${count})`;
    }
  }

  function renderMetadata(ticket) {
    setText("#metaId", shortId(ticket));
    setText("#metaCreated", HD.formatDate(ticket.fecha_creacion));
    setText("#metaUpdated", HD.formatDate(ticket.updated_at || ticket.fecha_creacion));
    setText("#metaSla", HD.formatDate(ticket.fecha_limite_sla));
    setText("#metaResolved", HD.formatDate(ticket.fecha_resolucion));
    setText("#metaClosed", HD.formatDate(ticket.fecha_cierre));
  }

  function render() {
    const ticket = state.ticket;
    if (!ticket) return;
    renderHead(ticket);
    renderFacts(ticket);
    renderSlaBanner(ticket);
    renderManagement(ticket);
    renderComments(ticket);
    renderAssetCard(ticket);
    renderMetadata(ticket);

    const description = $("#ticketDescripcion");
    if (description) description.textContent = ticket.descripcion || "Sin descripción.";
  }

  async function load() {
    try {
      const data = await HD.get("tickets.php", { id: state.id });
      state.ticket = data.ticket;

      const [assetData, techs] = await Promise.all([
        data.ticket.activo_codigo
          ? HD.get("activos.php", { codigo: data.ticket.activo_codigo }).catch(() => null)
          : Promise.resolve(null),
        HD.loadTechnicians(),
      ]);

      state.asset = assetData ? assetData.activo : null;
      state.historial = assetData ? assetData.historial || [] : [];

      if (data.ticket.tecnico_id && !techs.some((tech) => tech.id === data.ticket.tecnico_id)) {
        techs.push({ id: data.ticket.tecnico_id, nombre: data.ticket.tecnico_nombre || "Técnico actual" });
      }
      state.techs = techs;

      render();
    } catch (error) {
      if (error.status === 404) {
        showError("No se encontró el ticket solicitado. Puede haber sido eliminado o el enlace no es válido.");
      } else {
        HD.toast(error.message || "No se pudo cargar el ticket.", "danger");
      }
    }
  }

  async function changeEstado(estado) {
    const ticket = state.ticket;
    if (!ticket) return;
    try {
      await HD.patch("tickets.php", { estado }, { id: ticket.id, action: "estado" });
      HD.toast("Estado del ticket actualizado.", "success");
      await load();
    } catch (error) {
      HD.toast(error.message || "No se pudo actualizar el estado.", "danger");
    }
  }

  async function submitComment(event) {
    event.preventDefault();
    const textarea = $("#nuevoComentario");
    const message = textarea ? textarea.value.trim() : "";
    if (!message) {
      HD.toast("Escribe un comentario antes de publicar.", "warning");
      textarea && textarea.focus();
      return;
    }

    const button = event.currentTarget.querySelector("button[type=submit]");
    HD.setButtonBusy(button, true, "Publicando…");
    try {
      await HD.post("tickets.php", { mensaje: message }, { id: state.ticket.id, action: "comentario" });
      if (textarea) textarea.value = "";
      HD.toast("Comentario publicado.", "success");
      await load();
    } catch (error) {
      HD.toast(error.message || "No se pudo publicar el comentario.", "danger");
    } finally {
      HD.setButtonBusy(button, false);
    }
  }

  async function submitState(event) {
    event.preventDefault();
    const select = $("#cambioEstado");
    if (!select) return;
    const estado = select.value;
    if (!estado) return;
    if (estado === state.ticket.estado) {
      HD.toast("El ticket ya está en ese estado.", "primary");
      return;
    }
    const button = event.currentTarget.querySelector("button[type=submit]");
    HD.setButtonBusy(button, true, "Aplicando…");
    try {
      await changeEstado(estado);
    } finally {
      HD.setButtonBusy(button, false);
    }
  }

  async function submitAssignment(event) {
    event.preventDefault();
    const select = $("#asignarTecnico");
    const tecnicoId = select ? select.value : "";
    if (!tecnicoId) {
      HD.toast("Selecciona un técnico para asignar.", "warning");
      return;
    }
    const button = event.currentTarget.querySelector("button[type=submit]");
    HD.setButtonBusy(button, true, "Asignando…");
    try {
      await HD.patch("tickets.php", { tecnico_id: tecnicoId }, { id: state.ticket.id, action: "asignar" });
      HD.toast("Ticket asignado correctamente.", "success");
      await load();
    } catch (error) {
      HD.toast(error.message || "No se pudo asignar el ticket.", "danger");
    } finally {
      HD.setButtonBusy(button, false);
    }
  }

  async function shareTicket() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      HD.toast("Enlace del ticket copiado al portapapeles.", "success");
    } catch (error) {
      HD.toast(window.location.href, "primary");
    }
  }

  function bindEvents() {
    const commentForm = $("#commentForm");
    if (commentForm) commentForm.addEventListener("submit", submitComment);

    const stateForm = $("#stateForm");
    if (stateForm) stateForm.addEventListener("submit", submitState);

    const assignForm = $("#assignForm");
    if (assignForm) assignForm.addEventListener("submit", submitAssignment);

    const share = $("#shareTicket");
    if (share) share.addEventListener("click", shareTicket);

    $$("[data-phase-six]").forEach((button) => {
      button.addEventListener("click", () => {
        HD.toast("El acta de cierre en PDF se habilitará en la Fase 6.", "primary");
      });
    });
  }

  function init() {
    state.id = new URLSearchParams(window.location.search).get("id") || "";
    bindEvents();

    if (!state.id || !/^[a-f0-9]{24}$/i.test(state.id)) {
      showError("El enlace no incluye un identificador de ticket válido. Vuelve a la bandeja para abrir un ticket.");
      return;
    }

    load();

    window.setInterval(() => {
      if (state.ticket) {
        renderHead(state.ticket);
        renderSlaBanner(state.ticket);
        renderComments(state.ticket);
      }
    }, 60000);
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("#ticketTitle")) return;
    HD.auth.ready.then(init).catch(() => {});
  });
})();
