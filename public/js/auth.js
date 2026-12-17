/* =========================================================
   HelpDesk ESPE - Sesión, roles y utilidades de interfaz
   ========================================================= */
(function () {
  "use strict";

  const page = document.body.dataset.page || "";
  const isLoginPage = page === "login" || document.body.classList.contains("login-page");
  const isInternal = !isLoginPage;

  function $(selector, ctx) {
    return (ctx || document).querySelector(selector);
  }

  function $$(selector, ctx) {
    return Array.from((ctx || document).querySelectorAll(selector));
  }

  function safeNext() {
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next") || "";
    if (!next) return "dashboard.html";
    if (!/^[a-zA-Z0-9_\-./?=&%#]+$/.test(next)) return "dashboard.html";
    if (next.startsWith("//") || next.includes("://")) return "dashboard.html";
    return next;
  }

  function loginUrl() {
    const file = window.location.pathname.split("/").pop() || "dashboard.html";
    const next = file + window.location.search;
    return "index.html?next=" + encodeURIComponent(next);
  }

  function populateUser(user) {
    if (!user) return;

    $$("[data-user-name]").forEach((el) => {
      el.textContent = user.nombre || "Usuario";
    });
    $$("[data-user-role]").forEach((el) => {
      el.textContent = HD.roleLabel(user.rol);
    });
    $$("[data-user-initials]").forEach((el) => {
      el.textContent = HD.initials(user.nombre);
    });
    $$("[data-user-email]").forEach((el) => {
      el.textContent = user.email || "";
    });

    // Respaldo para las cabeceras de la maqueta que aún no tienen data-attributes.
    $$(".topbar .dropdown > button").forEach((button) => {
      const avatar = button.querySelector(".avatar");
      if (avatar) avatar.textContent = HD.initials(user.nombre);
      const name = button.querySelector(".fw-semibold");
      if (name) name.textContent = user.nombre || "Usuario";
      const role = button.querySelector(".text-muted");
      if (role) role.textContent = HD.roleLabel(user.rol);
    });
  }

  function applyRole(user) {
    const admin = !!user && user.rol === "admin_tecnico";
    document.body.dataset.role = (user && user.rol) || "";
    $$("[data-admin-only]").forEach((el) => {
      el.hidden = !admin;
    });
    $$("[data-final-only]").forEach((el) => {
      el.hidden = admin;
    });
  }

  function bindUi() {
    $$(".sidebar .nav-link").forEach((link) => {
      if (link.dataset.page === page) link.classList.add("active");
    });

    $$("[data-toggle-password]").forEach((button) => {
      button.addEventListener("click", () => {
        const input = $(button.dataset.togglePassword);
        if (!input) return;
        const showing = input.type === "text";
        input.type = showing ? "password" : "text";
        button.innerHTML = showing ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>';
        button.setAttribute("aria-label", showing ? "Mostrar contraseña" : "Ocultar contraseña");
      });
    });

    $$("[data-logout]").forEach((link) => {
      link.addEventListener("click", async (event) => {
        event.preventDefault();
        try {
          await HD.post("auth.php", {}, { action: "logout" });
        } catch (error) {
          // La sesión pudo haber expirado; de todos modos volvemos al login.
        }
        window.location.href = "index.html";
      });
    });

    const year = new Date().getFullYear();
    $$("[data-current-year]").forEach((el) => {
      el.textContent = String(year);
    });
  }

  function bindLogin() {
    const form = $("#loginForm");
    if (!form) return;

    const errorBox = $("#loginError");
    const submit = form.querySelector("button[type=submit]");

    function showError(message) {
      if (!errorBox) {
        HD.toast(message, "danger");
        return;
      }
      errorBox.textContent = message;
      errorBox.classList.remove("d-none");
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (errorBox) errorBox.classList.add("d-none");

      const email = String($("#email", form).value || "").trim();
      const password = String($("#password", form).value || "");

      if (!email || !password) {
        showError("Ingresa tu correo y contraseña.");
        return;
      }

      HD.setButtonBusy(submit, true, "Validando…");
      try {
        await HD.post("auth.php", { email, password }, { action: "login" });
        window.location.href = safeNext();
      } catch (error) {
        showError(error.message || "No se pudo iniciar sesión.");
      } finally {
        HD.setButtonBusy(submit, false);
      }
    });

    // Si ya hay una sesión activa y llegamos con un destino, continuamos.
    if (new URLSearchParams(window.location.search).get("next")) {
      HD.get("auth.php", { action: "me" })
        .then(() => window.location.replace(safeNext()))
        .catch(() => {});
    }
  }

  async function bootstrap() {
    bindUi();

    if (isLoginPage) {
      bindLogin();
      return null;
    }

    try {
      const data = await HD.get("auth.php", { action: "me" });
      const user = data.user;
      HD.auth.user = user;
      populateUser(user);
      applyRole(user);

      if (page !== "dashboard") {
        HD.refreshSlaMini();
      }

      window.dispatchEvent(new CustomEvent("hd:ready", { detail: { user } }));
      return user;
    } catch (error) {
      if (error.status === 401) {
        window.location.replace(loginUrl());
        return null;
      }
      HD.toast(error.message || "No se pudo validar la sesión.", "danger");
      throw error;
    }
  }

  const auth = {
    ready: null,
    user: null,
    isAdmin: () => !!auth.user && auth.user.rol === "admin_tecnico",
    requireUser: () => auth.ready,
    safeNext,
    loginUrl,
  };

  HD.auth = auth;

  let redirecting = false;
  window.addEventListener("hd:unauthorized", () => {
    if (!isInternal || redirecting) return;
    redirecting = true;
    window.location.replace(loginUrl());
  });

  auth.ready = bootstrap();
})();
