/* =========================================================
   HelpDesk ESPE - Escaneo QR desde el celular
   ========================================================= */
(function () {
  "use strict";

  const $ = (selector, ctx) => (ctx || document).querySelector(selector);

  const state = {
    asset: null,
    historial: [],
  };

  function setText(selector, value) {
    const el = $(selector);
    if (el) el.textContent = value;
  }

  function showError(message) {
    const box = $("#scanFormError");
    if (box) {
      box.textContent = message;
      box.classList.remove("d-none");
    } else {
      HD.toast(message, "danger");
    }
  }

  function clearError() {
    const box = $("#scanFormError");
    if (box) {
      box.textContent = "";
      box.classList.add("d-none");
    }
  }

  function togglePanels(found) {
    const start = $("#scanStart");
    const result = $("#scanResult");
    if (start) start.classList.toggle("d-none", !!found);
    if (result) result.classList.toggle("d-none", !found);
  }

  function renderAsset() {
    const asset = state.asset || {};
    const history = state.historial || [];

    setText("#scanAssetCode", asset.codigo || "—");
    setText(
      "#scanAssetType",
      [asset.tipo, [asset.marca, asset.modelo].filter(Boolean).join(" ")].filter(Boolean).join(" · ") || "—"
    );
    setText("#scanAssetLocation", asset.ubicacion || "Sin ubicación");
    setText("#scanHistory", `${history.length} ${history.length === 1 ? "ticket previo" : "tickets previos"}`);

    const estado = $("#scanAssetEstado");
    if (estado) estado.innerHTML = HD.assetEstadoBadge(asset.estado);

    const last = history[0] || null;
    const lastBox = $("#scanLast");
    if (lastBox) {
      lastBox.classList.toggle("d-none", !last);
      if (last) {
        lastBox.innerHTML = `Último: ${HD.badgeEstado(last.estado)}`;
      }
    }

    clearError();
    togglePanels(true);
  }

  async function lookup(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) {
      HD.toast("Escribe o escanea el código del activo.", "warning");
      return;
    }

    const input = $("#scanManualInput");
    if (input) input.disabled = true;

    try {
      const data = await HD.get("activos.php", { codigo: code });
      state.asset = data.activo;
      state.historial = data.historial || [];
      renderAsset();

      const url = new URL(window.location.href);
      url.searchParams.set("codigo", code);
      window.history.replaceState({}, "", url);

      const form = $("#scanReportForm");
      if (form) form.reset();
    } catch (error) {
      state.asset = null;
      state.historial = [];
      togglePanels(false);
      HD.toast(error.message || "No se encontró el activo.", "warning");
      if (input) input.focus();
    } finally {
      if (input) input.disabled = false;
    }
  }

  function resetScan() {
    state.asset = null;
    state.historial = [];
    togglePanels(false);
    clearError();

    const input = $("#scanManualInput");
    if (input) {
      input.value = "";
      input.focus();
    }
    const form = $("#scanReportForm");
    if (form) form.reset();

    const url = new URL(window.location.href);
    url.searchParams.delete("codigo");
    window.history.replaceState({}, "", url);
  }

  async function submitReport(event) {
    event.preventDefault();
    clearError();

    if (!state.asset) {
      showError("Primero identifica el activo escaneando su código QR.");
      return;
    }

    const titulo = $("#scanTitulo") ? $("#scanTitulo").value.trim() : "";
    const descripcion = $("#scanDescripcion") ? $("#scanDescripcion").value.trim() : "";
    const prioridad = $("#scanPrioridad") ? $("#scanPrioridad").value : "";

    if (!titulo) return showError("Escribe un título para la falla.");
    if (!descripcion) return showError("Describe la falla y desde cuándo ocurre.");
    if (!prioridad) return showError("Selecciona la prioridad del ticket.");

    const submit = event.currentTarget.querySelector("button[type=submit]");
    HD.setButtonBusy(submit, true, "Enviando…");

    try {
      const data = await HD.post("tickets.php", {
        activo_id: state.asset.id,
        titulo,
        descripcion,
        prioridad,
      });
      HD.toast("Ticket creado. Te llevamos al detalle…", "success");
      if (data.ticket && data.ticket.id) {
        window.setTimeout(() => {
          window.location.href = `ticket-detalle.html?id=${encodeURIComponent(data.ticket.id)}`;
        }, 700);
      } else {
        window.setTimeout(() => {
          window.location.href = "tickets.html";
        }, 700);
      }
    } catch (error) {
      showError(error.message || "No se pudo crear el ticket.");
    } finally {
      HD.setButtonBusy(submit, false);
    }
  }

  function bindEvents() {
    const manualForm = $("#scanManualForm");
    if (manualForm) {
      manualForm.addEventListener("submit", (event) => {
        event.preventDefault();
        lookup($("#scanManualInput") ? $("#scanManualInput").value : "");
      });
    }

    const reportForm = $("#scanReportForm");
    if (reportForm) reportForm.addEventListener("submit", submitReport);

    const reset = $("#scanReset");
    if (reset) reset.addEventListener("click", resetScan);

    const camera = $("#btnCamera");
    if (camera) {
      camera.addEventListener("click", () => {
        HD.toast("La lectura real con cámara se habilitará en la Fase 6 (requiere HTTPS o localhost).", "primary");
      });
    }
  }

  function init() {
    bindEvents();

    const code = new URLSearchParams(window.location.search).get("codigo") || "";
    if (code) {
      if ($("#scanManualInput")) $("#scanManualInput").value = code.toUpperCase();
      lookup(code);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("#scanResult")) return;
    HD.auth.ready.then(init).catch(() => {});
  });
})();
