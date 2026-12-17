/* =========================================================
   HelpDesk ESPE - Cliente REST y utilidades compartidas
   Fase 5: reemplaza la maqueta por llamadas reales a la API.
   ========================================================= */
(function () {
  "use strict";

  const scriptUrl = document.currentScript ? document.currentScript.src : window.location.href;
  const API_ROOT = new URL("../../api/", scriptUrl).href;

  const ESTADOS = {
    abierto: "Abierto",
    en_proceso: "En proceso",
    resuelto: "Resuelto",
    cerrado: "Cerrado",
  };

  const PRIORIDADES = {
    critica: "Crítica",
    alta: "Alta",
    media: "Media",
    baja: "Baja",
  };

  const SLA_LABELS = {
    en_tiempo: "En tiempo",
    por_vencer: "Por vencer",
    vencido: "Vencido",
    cumplido: "Cumplido",
    incumplido: "Incumplido",
    sin_sla: "Sin SLA",
  };

  const ASSET_ESTADOS = {
    activo: "Operativo",
    operativo: "Operativo",
    mantenimiento: "Mantenimiento",
    baja: "Baja",
  };

  const ROLE_LABELS = {
    admin_tecnico: "Administrador técnico",
    usuario_final: "Usuario final",
  };

  const CHART_COLORS = Object.freeze({
    green: "#05c274",
    greenDark: "#047857",
    lime: "#bcfb89",
    cyan: "#85d5f6",
    teal: "#094542",
    ink: "#123b36",
    muted: "#5f7c76",
    grid: "#e8f4ed",
    red: "#d64545",
    amber: "#e0a11b",
    closed: "#6b8f88",
    white: "#ffffff",
  });

  const ESTADO_CHART_COLORS = {
    abierto: CHART_COLORS.cyan,
    en_proceso: CHART_COLORS.lime,
    resuelto: CHART_COLORS.green,
    cerrado: CHART_COLORS.closed,
  };

  class ApiError extends Error {
    constructor(message, options) {
      super(message);
      this.name = "ApiError";
      const opts = options || {};
      this.code = opts.code || "ERROR";
      this.status = Number(opts.status || 0);
      this.details = opts.details || null;
    }
  }

  async function request(endpoint, options) {
    const opts = options || {};
    const url = new URL(endpoint, API_ROOT);

    if (opts.query) {
      Object.keys(opts.query).forEach((key) => {
        const value = opts.query[key];
        if (value !== undefined && value !== null && value !== "") {
          url.searchParams.set(key, String(value));
        }
      });
    }

    const config = {
      method: opts.method || "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
      cache: "no-store",
    };

    if (opts.body !== undefined && opts.body !== null && config.method !== "GET") {
      config.headers["Content-Type"] = "application/json";
      config.body = JSON.stringify(opts.body);
    }

    let response;
    try {
      response = await fetch(url, config);
    } catch (error) {
      throw new ApiError("No se pudo conectar con la API. Verifica que el servidor PHP esté activo.", {
        code: "NETWORK_ERROR",
      });
    }

    const raw = await response.text();
    let payload = null;
    if (raw) {
      try {
        payload = JSON.parse(raw);
      } catch (error) {
        throw new ApiError("La API devolvió una respuesta no válida.", {
          code: "INVALID_RESPONSE",
          status: response.status,
        });
      }
    }

    if (!response.ok || !payload || payload.ok !== true) {
      const apiError = (payload && payload.error) || {};
      const err = new ApiError(apiError.message || `Error HTTP ${response.status}`, {
        code: apiError.code || "HTTP_ERROR",
        status: response.status,
        details: apiError.details || null,
      });
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent("hd:unauthorized", { detail: err }));
      }
      throw err;
    }

    return payload.data;
  }

  function get(endpoint, query) {
    return request(endpoint, { query: query });
  }

  function post(endpoint, body, query) {
    return request(endpoint, { method: "POST", body: body || {}, query: query });
  }

  function patch(endpoint, body, query) {
    return request(endpoint, { method: "PATCH", body: body || {}, query: query });
  }

  function del(endpoint, query) {
    return request(endpoint, { method: "DELETE", query: query });
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value).replace(/[&<>"']/g, (char) => {
      switch (char) {
        case "&": return "&amp;";
        case "<": return "&lt;";
        case ">": return "&gt;";
        case '"': return "&quot;";
        case "'": return "&#39;";
        default: return char;
      }
    });
  }

  const DATE_FMT = new Intl.DateTimeFormat("es-EC", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const DATE_TIME_FMT = new Intl.DateTimeFormat("es-EC", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  function toDate(iso) {
    if (!iso) return null;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function formatDate(iso, dateOnly) {
    const date = toDate(iso);
    if (!date) return "—";
    return (dateOnly ? DATE_FMT : DATE_TIME_FMT).format(date);
  }

  function durationShort(ms) {
    const abs = Math.abs(Number(ms) || 0);
    const minutes = Math.round(abs / 60000);
    if (minutes < 1) return "menos de 1 min";
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours < 24) return rest ? `${hours} h ${String(rest).padStart(2, "0")} min` : `${hours} h`;
    const days = Math.floor(hours / 24);
    return `${days} d`;
  }

  function timeAgo(iso) {
    const date = toDate(iso);
    if (!date) return "—";
    const diff = date.getTime() - Date.now();
    const abs = Math.abs(diff);
    if (abs < 45000) return "ahora";
    const prefix = diff < 0 ? "hace " : "en ";
    return prefix + durationShort(abs);
  }

  function deadlineText(iso) {
    const date = toDate(iso);
    if (!date) return "Sin límite";
    const diff = date.getTime() - Date.now();
    if (diff <= 0) return `Venció ${timeAgo(iso)}`;
    return `Quedan ${durationShort(diff)}`;
  }

  function pct(part, total) {
    const t = Number(total) || 0;
    if (!t) return 0;
    return Math.round((Number(part) / t) * 100);
  }

  function badge(label, className) {
    return `<span class="badge-soft ${escapeHtml(className)}">${escapeHtml(label)}</span>`;
  }

  function badgeEstado(estado) {
    const key = String(estado || "");
    const safeClass = Object.prototype.hasOwnProperty.call(ESTADOS, key) ? `estado-${key}` : "estado-cerrado";
    return badge(ESTADOS[key] || key || "Sin estado", safeClass);
  }

  function badgePrioridad(prioridad, withPrefix) {
    const key = String(prioridad || "");
    const safeClass = Object.prototype.hasOwnProperty.call(PRIORIDADES, key) ? `prioridad-${key}` : "prioridad-baja";
    const label = PRIORIDADES[key] || key || "Sin prioridad";
    return badge(withPrefix ? `Prioridad ${label.toLowerCase()}` : label, safeClass);
  }

  function badgeSla(estadoSla, labelOverride) {
    const key = String(estadoSla || "sin_sla");
    const safeClass = Object.prototype.hasOwnProperty.call(SLA_LABELS, key) ? `sla-${key}` : "sla-sin_sla";
    return badge(labelOverride || SLA_LABELS[key] || key, safeClass);
  }

  function assetEstadoBadge(estado) {
    const key = String(estado || "").toLowerCase();
    const label = ASSET_ESTADOS[key] || estado || "Sin estado";
    let className = "estado-cerrado";
    if (key === "activo" || key === "operativo") className = "estado-resuelto";
    else if (key === "mantenimiento") className = "estado-en_proceso";
    return badge(label, className);
  }

  function slaStateOf(ticket) {
    return (ticket && ticket.sla && ticket.sla.estado_sla) || "sin_sla";
  }

  function slaCell(ticket) {
    const state = slaStateOf(ticket);
    const finalized = state === "cumplido" || state === "incumplido";
    let width = 100;
    if (!finalized && state !== "vencido") {
      const remaining = Number(ticket && ticket.sla ? ticket.sla.porcentaje_restante : 100);
      width = Math.max(0, Math.min(100, 100 - (Number.isFinite(remaining) ? remaining : 100)));
    }
    let cls = "";
    if (state === "por_vencer") cls = "warn";
    else if (state === "vencido" || state === "incumplido") cls = "danger";
    else if (state === "cumplido") cls = "";
    return `
      <div class="d-flex align-items-center gap-2">
        ${badgeSla(state)}
        <div class="progress flex-grow-1" style="height:6px;">
          <div class="progress-bar progress-bar-sla ${cls}" style="width:${width}%;"></div>
        </div>
      </div>`;
  }

  function slaColor(state) {
    if (state === "vencido" || state === "incumplido") return CHART_COLORS.red;
    if (state === "por_vencer") return CHART_COLORS.amber;
    if (state === "cumplido" || state === "en_tiempo") return CHART_COLORS.green;
    return CHART_COLORS.closed;
  }

  function assetIcon(tipo) {
    const key = String(tipo || "").toLowerCase();
    if (key.includes("laptop")) return "bi-laptop";
    if (key.includes("desktop")) return "bi-pc-display";
    if (key.includes("proyector")) return "bi-projector";
    if (key.includes("impresora")) return "bi-printer";
    if (key.includes("switch")) return "bi-ethernet";
    return "bi-pc-display";
  }

  function roleLabel(rol) {
    return ROLE_LABELS[rol] || rol || "Usuario";
  }

  function initials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "HD";
    return parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
  }

  function emptyRow(colspan, message, icon) {
    return `<tr><td colspan="${colspan}">
      <div class="empty-state">
        <i class="bi ${escapeHtml(icon || "bi-inbox")}"></i>
        <div>${escapeHtml(message)}</div>
      </div>
    </td></tr>`;
  }

  function toast(message, variant) {
    if (typeof bootstrap === "undefined") {
      console.log(message);
      return;
    }
    let container = document.getElementById("toastContainer");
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
      info: "bi-info-circle",
    };
    const kind = variant || "primary";
    const el = document.createElement("div");
    el.className = `toast align-items-center border-0 text-bg-${kind}`;
    el.setAttribute("role", "status");
    el.innerHTML = `
      <div class="d-flex">
        <div class="toast-body d-flex align-items-center gap-2">
          <i class="bi ${icons[kind] || icons.primary}"></i>
          <span class="hd-toast-text"></span>
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Cerrar"></button>
      </div>`;
    el.querySelector(".hd-toast-text").textContent = message;
    container.appendChild(el);
    const instance = new bootstrap.Toast(el, { delay: 3800 });
    el.addEventListener("hidden.bs.toast", () => el.remove());
    instance.show();
  }

  function setButtonBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>${escapeHtml(label || "Procesando…")}`;
    } else {
      button.disabled = false;
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  }

  function renderSlaMini(resumen) {
    if (!resumen) return;
    const percent = Math.round(Number(resumen.porcentaje_cumplimiento_sla) || 0);
    const ok = Number(resumen.sla_cumplidos) || 0;
    const bad = Number(resumen.sla_incumplidos) || 0;

    document.querySelectorAll(".sidebar-card").forEach((card) => {
      const strong = card.querySelector("strong");
      if (strong) strong.textContent = `${percent}%`;
      const bar = card.querySelector(".progress-bar");
      if (bar) bar.style.width = `${percent}%`;
      const rows = card.querySelectorAll(".d-flex.justify-content-between");
      const spans = rows.length ? rows[rows.length - 1].querySelectorAll("span") : [];
      if (spans.length >= 2) {
        spans[0].textContent = `${ok} cumplidos`;
        spans[1].textContent = `${bad} incumplidos`;
      }
    });
  }

  let slaMiniPromise = null;
  function refreshSlaMini() {
    if (!document.querySelector(".sidebar-card")) return Promise.resolve(null);
    if (slaMiniPromise) return slaMiniPromise;
    slaMiniPromise = get("dashboard.php", { reporte: "resumen" })
      .then((data) => {
        renderSlaMini(data.resumen);
        return data.resumen;
      })
      .catch(() => null)
      .finally(() => {
        slaMiniPromise = null;
      });
    return slaMiniPromise;
  }

  async function loadTechnicians() {
    const map = new Map();
    try {
      const data = await get("dashboard.php", { reporte: "tecnicos" });
      (data.tecnicos && data.tecnicos.data ? data.tecnicos.data : []).forEach((item) => {
        if (item.tecnico_id) map.set(item.tecnico_id, item.nombre || "Técnico");
      });
    } catch (error) {
      // La lista de técnicos es opcional para el flujo de usuario final.
    }

    const user = window.HD && HD.auth && HD.auth.user;
    if (user && user.rol === "admin_tecnico" && user.id) {
      map.set(user.id, user.nombre || "Técnico");
    }

    return Array.from(map.entries()).map(([id, nombre]) => ({ id, nombre }));
  }

  function fillTechnicianSelect(select, technicians, options) {
    if (!select) return;
    const opts = options || {};
    const current = opts.selected || select.value || "";
    const base = opts.emptyLabel !== undefined ? opts.emptyLabel : "Sin asignar";
    const rows = [];
    if (base !== null) rows.push(`<option value="">${escapeHtml(base)}</option>`);
    (technicians || []).forEach((tech) => {
      rows.push(`<option value="${escapeHtml(tech.id)}">${escapeHtml(tech.nombre)}</option>`);
    });
    select.innerHTML = rows.join("");
    if (current && Array.from(select.options).some((opt) => opt.value === current)) {
      select.value = current;
    } else if (current && opts.keepUnknown) {
      const extra = document.createElement("option");
      extra.value = current;
      extra.textContent = opts.unknownLabel || "Técnico actual";
      select.appendChild(extra);
      select.value = current;
    } else {
      select.value = "";
    }
  }

  window.HD = {
    API_ROOT,
    ApiError,
    request,
    get,
    post,
    patch,
    del,
    escapeHtml,
    formatDate,
    timeAgo,
    deadlineText,
    durationShort,
    pct,
    badge,
    badgeEstado,
    badgePrioridad,
    badgeSla,
    assetEstadoBadge,
    assetEstadoLabel: (estado) => ASSET_ESTADOS[String(estado || "").toLowerCase()] || estado || "Sin estado",
    slaStateOf,
    slaCell,
    slaColor,
    assetIcon,
    roleLabel,
    initials,
    emptyRow,
    toast,
    setButtonBusy,
    renderSlaMini,
    refreshSlaMini,
    loadTechnicians,
    fillTechnicianSelect,
    ESTADOS,
    PRIORIDADES,
    SLA_LABELS,
    ASSET_ESTADOS,
    ROLE_LABELS,
    CHART_COLORS,
    ESTADO_CHART_COLORS,
  };

  // Compatibilidad con los onclick de la maqueta que aún se conservan.
  window.hdToast = toast;
})();
