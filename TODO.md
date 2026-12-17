# TODO - Mesa de Ayuda (HelpDesk) y Gestión de Tickets TI con SLA + QR

> Proyecto basado en `instructivo.md` (revisión 17-12-2026).
> Modo de trabajo: **todo local** (el usuario expondrá con túnel después). No se despliega a Vercel en esta fase.

## 0) Resumen del proyecto
Aplicación web de Mesa de Ayuda para gestionar tickets de soporte TI, con:
- Backend/API REST en **PHP 8.x** (JSON).
- Base de datos **MongoDB** (documentos anidados + aggregation pipelines).
- Frontend **HTML5/CSS3/Bootstrap 5/JS (Fetch API)**.
- Gráficos con **Chart.js** (o ApexCharts).
- QR por activo (generación en PHP + lectura por escáner HID o móvil en la misma red).
- PDF de acta de cierre con **dompdf**.
- Dependencias con **Composer**.

---

## 1) Decisiones de arquitectura (local-first)

### Estructura de carpetas propuesta
```text
Proyecto/
├── api/                      # Endpoints REST PHP (responden JSON)
│   ├── auth.php              # login/logout/me
│   ├── activos.php           # CRUD activos + búsqueda por código (?codigo=...)
│   ├── tickets.php           # CRUD tickets + cambios de estado + comentarios
│   └── dashboard.php         # métricas/agregaciones para gráficos y SLA
├── config/
│   ├── bootstrap.php         # dotenv, CORS local, headers JSON, helpers de respuesta/errores
│   └── db.php                # conexión MongoDB (singleton/cliente compartido)
├── setup/
│   ├── install.php           # crea colecciones, validadores $jsonSchema e índices
│   └── seed.php              # datos semilla (>=10 activos, >=15 tickets)
├── public/                   # Frontend
│   ├── index.html            # login
│   ├── dashboard.html        # tablero (gráficos + semáforo SLA)
│   ├── activos.html          # gestión de activos + generación/visualización QR
│   ├── tickets.html          # listado/creación/gestión de tickets
│   ├── ticket-detalle.html   # detalle ticket + comentarios + cierre + PDF
│   ├── scan.html             # vista móvil (Modalidad 2) lectura QR con cámara
│   ├── css/
│   │   └── styles.css
│   └── js/
│       ├── api.js            # wrapper fetch (base URL, JSON, manejo errores)
│       ├── auth.js
│       ├── dashboard.js
│       ├── activos.js
│       ├── tickets.js
│       └── scan.js
├── docs/
│   └── postman/              # colección Postman (entregable)
├── exports/                  # PDFs generados (opcional, según implementación)
├── vendor/                   # Composer (ignorado en git)
├── .env                      # real (ignorado en git)
├── .env.example              # plantilla (sí se versiona)
├── .gitignore
├── composer.json
├── composer.lock
├── README.md
├── TODO.md
└── instructivo.md
```

### Convenciones API (REST/JSON)
- Respuestas siempre `Content-Type: application/json; charset=utf-8`.
- Verbos: `GET` (leer), `POST` (crear/login), `PUT/PATCH` (actualizar/cambiar estado), `DELETE` (eliminar).
- Códigos: `200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`, `500 Internal Server Error`.
- Errores con formato consistente: `{ "ok": false, "error": { "code": "...", "message": "...", "details": ... } }`.
- Éxito con formato consistente: `{ "ok": true, "data": ... }`.
- Auth basada en sesión PHP (`$_SESSION`) para simplicidad local (adecuado para túnel local).

### Modelado MongoDB (colecciones)
- `usuarios`
  - `_id`, `nombre`, `email` (único), `password_hash`, `rol` (`admin_tecnico` | `usuario_final`), `activo`, `created_at`, `updated_at`.
- `activos`
  - `_id`, `codigo` (único, ej. `ACT-LAB01-045`), `tipo`, `marca`, `modelo`, `serie`, `ubicacion`, `estado`, `qr_path`/`qr_payload`, `created_at`, `updated_at`.
- `tickets`
  - `_id`, `activo_id`, `activo_codigo` (denormalizado para consulta rápida), `reportante_id`, `tecnico_id` (nullable), `titulo`, `descripcion`, `prioridad` (`critica|alta|media|baja`), `estado` (`abierto|en_proceso|resuelto|cerrado`), `sla_horas`, `fecha_creacion`, `fecha_limite_sla`, `fecha_resolucion` (nullable), `fecha_cierre` (nullable), `comentarios` (**anidados**: autor_id, autor_nombre, rol, mensaje, fecha), `created_at`, `updated_at`.

> Nota: los comentarios van **anidados dentro del ticket** (requisito del instructivo) para historial/seguimiento.

---

## 2) Análisis de despliegue (Vercel) y riesgos / alternativas
> El usuario indicó que por ahora se trabajará **local + túnel**. Aun así se documenta el análisis pedido.

### Riesgos si se intentara desplegar tal cual en Vercel
1. **PHP no es runtime nativo de primera clase en Vercel**.
   - Requiere runtime comunitario (ej. `vercel-php`). Puede funcionar, pero no es soporte oficial.
2. **Extensión `mongodb` para PHP** en el runtime serverless.
   - Riesgo alto: la imagen/runtime puede no traer la extensión `ext-mongodb` requerida por `mongodb/mongodb`.
3. **Serverless = filesystem efímero**.
   - Guardar QR/PDFs en disco local no persiste entre invocaciones. Habría que generar on-the-fly (stream) o usar storage externo.
4. **Sesiones PHP en filesystem** no son confiables en serverless (instancias efímeras).
   - Para Vercel habría que usar JWT/cookies firmadas o storage de sesión externo.
5. **Cold starts y límites de ejecución**.
   - Afecta tiempos de respuesta; conexiones a MongoDB deben manejarse con cuidado.
6. **CORS / same-origin** si se separa frontend y backend.
   - Localmente se evita sirviendo todo desde el mismo origen.

### Alternativas recomendadas
- **Opción A (la elegida ahora, más simple):** Local + túnel (ngrok/cloudflared/localtunnel). Cero fricción con PHP sessions, extensión MongoDB y filesystem.
- **Opción B (deploy simple real para PHP):** Backend PHP en Railway/Render/Fly.io o hosting PHP con soporte `ext-mongodb`; frontend servido por el mismo PHP. Mantiene la arquitectura actual.
- **Opción C (si fuera obligatorio Vercel):** Frontend estático en Vercel + API PHP en otro host con `ext-mongodb`. (Híbrido; simple y estable).
- **Opción D (solo si se aceptara cambio de stack):** Reescribir API a Node/Edge para Vercel. **No aplica** porque el instructivo exige PHP.

**Conclusión:** Para este proyecto (PHP + ext-mongodb + sesiones + QR/PDF) la opción local + túnel / hosting PHP tradicional es la más segura y sencilla.

---

## 3) TODO por fases (con puntos de prueba / aprobación)

### FASE 0 — Inicio (esta entrega)
- [x] Leer `instructivo.md` y extraer requisitos.
- [x] Crear `TODO.md` con fases, pruebas y análisis de deploy.
- [x] Inicializar repositorio Git local.
- [x] Crear `.gitignore` (ignora `.env`, `vendor/`, etc.).
- [x] Crear `.env.example` (plantilla sin secretos).
- [x] Definir/confirmar estructura de carpetas con el usuario.
- [x] Usuario confirmó: trabajo **local + túnel** y MongoDB **local (localhost)**. Security relajada (proyecto académico).

### FASE 1 — Conexión MongoDB (PHP driver) + setup
- [x] Crear `composer.json` con dependencias:
  - `mongodb/mongodb`
  - `vlucas/phpdotenv`
  - `dompdf/dompdf`
  - `chillerlan/php-qrcode`
- [ ] Ejecutar `composer install` (genera `vendor/`). **(bloqueado hasta habilitar `ext-mongodb` en PHP)**
- [x] Crear `config/bootstrap.php` (carga `.env`, zona horaria, headers JSON, helper `json_response()`, manejo de errores, CORS, sesión).
- [x] Crear `config/db.php` (cliente MongoDB usando `MONGODB_URI` y `MONGODB_DB`).
- [x] Crear `setup/install.php`:
  - crea colecciones `usuarios`, `activos`, `tickets` (si no existen).
  - aplica validadores `$jsonSchema` básicos.
  - crea índices: `usuarios.email` único, `activos.codigo` único, `tickets.estado`, `tickets.prioridad`, `tickets.tecnico_id`, `tickets.fecha_creacion`.
- [x] Crear script de verificación de conexión (`setup/test_connection.php`).
- [x] Crear `.env` local (localhost) — **no versionado**.
- [x] **PRUEBA 1 (usuario):** conexión y `install.php` probados con éxito (MongoDB local + `ext-mongodb` v2 + `mongodb/mongodb` v2).
- [x] Subir avance al repo local (commit) tras aprobación.

### FASE 2 — Colecciones y datos semilla
- [x] Ajustar esquemas/validaciones según pruebas reales (base inicial lista en `install.php`).
- [x] Crear `setup/seed.php` con datos semilla:
  - >= 10 activos (tipos variados: laptop, proyector, impresora, switch).
  - >= 2 usuarios (1 admin/técnico, 1 usuario final) con `password_hash`.
  - >= 15 tickets con estados/prioridades variados, comentarios anidados y fechas que permiten probar SLA (en tiempo / por vencer / vencido).
  - Genera QR por activo (payload URL con `?codigo=` apuntando a `APP_URL`).
- [x] **PRUEBA 2 (usuario):** seed ejecutado correctamente; inserta la cantidad de datos esperada.
- [x] Commit tras aprobación.

### FASE 3 — API REST (PHP) + pruebas Postman (por endpoint)
> Regla de trabajo: **por cada endpoint/grupo se espera prueba del usuario en Postman antes de seguir**.

#### 3.1 Auth (Módulo A)
- [x] `POST /api/auth.php?action=login` (body JSON: email, password) -> 200/401.
- [x] `POST /api/auth.php?action=logout` -> 200.
- [x] `GET /api/auth.php?action=me` -> usuario actual / 401.
- [x] Middleware/helper de autorización por rol (`admin_tecnico`, `usuario_final`).
- [x] **PRUEBA 3.1:** Postman login/logout/me, credenciales inválidas, acceso sin sesión (validado por usuario).

#### 3.2 Activos + QR (Módulo B)
- [x] `GET /api/activos.php` (listar; filtros opcionales).
- [x] `GET /api/activos.php?codigo=ACT-...` (búsqueda por código para flujo QR + historial).
- [x] `GET /api/activos.php?id=...` (detalle).
- [x] `POST /api/activos.php` (crear activo; genera código QR del activo).
- [x] `PUT/PATCH /api/activos.php?id=...` (actualizar).
- [x] `DELETE /api/activos.php?id=...` (eliminar/desactivar; bloquea si tiene tickets salvo `force=1`).
- [x] `POST /api/activos.php?action=regenerar_qr&id=...` (regenerar QR).
- [x] Generación QR con librería Composer (payload = URL con `?codigo=`). Guardar/servir de forma compatible con entorno local (`config/qr.php` compartido con seed).
- [x] **PRUEBA 3.2:** Postman CRUD + búsqueda por código + regeneración QR (validado por usuario). Los endpoints aceptan `id` (ObjectId) o `codigo` (`ACT-...`).

#### 3.3 Tickets + SLA + comentarios (Módulo D)
- [x] `GET /api/tickets.php` (listar; filtros por estado/prioridad/técnico/activo/texto y paginación).
- [x] `GET /api/tickets.php?id=...` (detalle con comentarios anidados).
- [x] `POST /api/tickets.php` (crear ticket; calcula `sla_horas` y `fecha_limite_sla` según prioridad).
- [x] `PATCH /api/tickets.php?id=...&action=estado` (cambiar estado; setea fechas resolución/cierre y autoasigna técnico al pasar a `en_proceso`).
- [x] `PATCH /api/tickets.php?id=...&action=asignar` (asignar técnico; valida rol).
- [x] `POST /api/tickets.php?id=...&action=comentario` (agrega comentario anidado con `$push`).
- [x] Cálculo/etiqueta SLA en respuesta: `en_tiempo` / `por_vencer` / `vencido` / `cumplido` / `incumplido`.
- [x] Comentarios de sistema al cambiar estado/asignar (historial de seguimiento).
- [x] Corrección: `action=estado` también acepta `estado` por query string (antes solo body, por eso un cambio vía URL no persistía).
- [x] Corrección: el SLA se congela en `fecha_resolucion`/`fecha_cierre` para tickets `resuelto`/`cerrado` (antes el temporizador seguía corriendo).
- [x] **PRUEBA 3.3:** Postman crear ticket por prioridad, cambiar estados, agregar comentarios y verificar SLA (validado por usuario).
- [x] Ajustar fechas del seed para que los KPIs/SLA de demo sean creíbles (relativas a la fecha actual; incluye cumplidos e incumplidos y varias semanas).

#### 3.4 Dashboard / agregaciones (Módulo E - API)
- [x] `GET /api/dashboard.php?reporte=estado` -> dona (conteo por estado + colores).
- [x] `GET /api/dashboard.php?reporte=tecnicos` -> barras (tickets atendidos por técnico).
- [x] `GET /api/dashboard.php?reporte=sla&periodo=mes|semana` -> barras agrupadas (cumplimiento vs incumplimiento).
- [x] `GET /api/dashboard.php?reporte=resumen` -> KPIs (totales, backlog, vencidos, por vencer, % SLA).
- [x] `GET /api/dashboard.php?reporte=todos` -> todo en una sola respuesta (útil para el dashboard).
- [x] Implementado con **MongoDB aggregation pipelines** (`$group`, `$match`, `$dateToString`, `$cond`, `$sum`, `$addFields`).
- [x] Aclaración KPI: el % SLA solo evalúa tickets `resuelto`/`cerrado`; agregar uno `abierto` cambia totales/backlog pero no el % hasta resolverlo. Se exponen `sla_evaluados` y `sla_pendientes` para que sea evidente.
- [x] `Cache-Control: no-store` en respuestas API (evita ver resumen cacheado).
- [x] **PRUEBA 3.4:** Postman validó JSON de agregaciones y coherencia con datos semilla (validado por usuario).
- [x] Commit tras aprobación.

### FASE 4 — Maquetado Frontend (Bootstrap) 
- [x] Layout base (navbar, sidebar, contenedor, alertas, footer) responsive.
- [x] Pantalla login.
- [x] Pantalla dashboard (tarjetas KPI + 3 contenedores de gráficos + semáforo SLA).
- [x] Pantalla gestión de activos (tabla + modal crear/editar + vista/descarga QR).
- [x] Pantalla tickets (listado con filtros + formulario creación + badge SLA/estado).
- [x] Pantalla detalle ticket (historial comentarios, cambio estado, asignación, botón PDF).
- [x] Vista móvil `scan.html` (para Modalidad 2 QR).
- [x] Assets locales vendorizados: Bootstrap 5.3.3, Bootstrap Icons 1.11.3 y Chart.js 4.4.3.
- [x] Datos de ejemplo y gráficos de demostración con Chart.js (sin llamadas API todavía).
- [x] Identidad visual verde y gráficos con heurísticas de visualización: dona de estados, barras horizontales apiladas por técnico, SLA 100% apilado, tooltips con valores absolutos/porcentajes y etiquetas ARIA descriptivas.
- [x] Accesibilidad verificada con Lighthouse (100 en accesibilidad y SEO en las 6 pantallas).
- [x] **STOP / PRUEBA 4:** usuario revisó y aprobó el maquetado, la paleta verde y los gráficos antes de conectar lógica real.

### FASE 5 — Interactividad JS + integración API (Fetch async)
- [x] `public/js/api.js`: wrapper `fetch` (JSON, credenciales de sesión, manejo de errores, helpers de badges/fechas/SLA/toasts).
- [x] Auth front: login, guardar estado de sesión, protección de páginas, logout y visibilidad por rol (`data-admin-only` / `data-final-only`).
- [x] Activos front: CRUD vía API, búsqueda por código, QR (ver, descargar, regenerar), borrado bloqueado si tiene tickets.
- [x] Tickets front: listar/filtrar/paginar, búsqueda HID, crear, asignar técnico, cambiar estado, agregar comentarios (async).
- [x] Dashboard front: consumir endpoints de agregación y renderizar 3 gráficos (Chart.js) con datos en vivo.
- [x] Semáforo SLA en listado/detalle (verde/amarillo/rojo) y banner de cumplimiento.
- [x] `scan.html`: búsqueda por `?codigo=`, historial del activo y creación de ticket con redirección al detalle.
- [x] Pruebas en navegador: login admin/usuario final, creación de ticket, comentarios, cambio de estado, asignación, CRUD de activos, QR y borrado protegido.
- [x] Lighthouse 100 en accesibilidad, buenas prácticas y SEO en index, dashboard, tickets, activos, detalle y scan.
- [ ] **STOP / PRUEBA 5:** usuario prueba flujo completo en navegador.

### FASE 6 — QR (requisito clave) + PDF
- [ ] **Modalidad 1 (HID USB/Bluetooth):** campo de búsqueda rápida enfocado; al escanear (input + Enter) dispara `GET /api/activos.php?codigo=...` y precarga formulario de ticket con datos del activo + historial previo.
- [ ] **Modalidad 2 (móvil, misma red/túnel):** `scan.html` usa `html5-qrcode` (o cámara nativa) para leer QR y llamar API para crear incidencia / cambiar a "En Proceso".
- [ ] Endpoint/acción para generar/descargar Acta de Cierre en PDF (`dompdf/dompdf`) con: datos ticket, activo, historial comentarios, QR del equipo, espacio de firma/conformidad.
- [ ] **STOP / PRUEBA 6:** demo real de lectura QR (al menos una modalidad) + descarga de PDF.

### SEGURIDAD TRANSVERSAL — XSS, sesión y cookies
> Proyecto académico: medidas básicas y razonables, sin sobre-ingeniería.

- [x] Sesión endurecida en `config/bootstrap.php`: `session.use_strict_mode`, `session.use_only_cookies`, cookie `HttpOnly`, `SameSite=Lax`, `Secure` si HTTPS.
- [x] `session_regenerate_id(true)` al iniciar sesión (mitiga fijación de sesión).
- [x] Logout destruye datos de sesión y **elimina la cookie** con los mismos parámetros (`samesite`, `path`, etc.).
- [x] Expiración por inactividad (2 h) en `require_auth()`.
- [x] Cabeceras de seguridad básicas: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- [x] Helper `clean_text()` en backend: recorta, elimina caracteres de control y limita longitud de entradas.
- [ ] Aplicar `clean_text()` en todos los campos de texto de las APIs (activos, tickets, comentarios).
- [ ] **XSS en frontend:** escapar SIEMPRE al renderizar datos con `textContent` o helper `escapeHtml()` (nunca `innerHTML` con datos de usuario/API).
- [ ] Validar/whitelist de parámetros de URL (`estado`, `prioridad`, `tipo`, etc.) y rechazar valores fuera del dominio permitido.
- [ ] (Opcional) CSP básica en frontend para bloquear scripts inline no confiables.
- [ ] No exponer `password_hash` ni datos sensibles en respuestas JSON (ya cubierto en `public_user`).

### FASE 7 — Revisión, hardening y entregables
- [ ] Validaciones de entrada (backend y frontend).
- [ ] Manejo uniforme de errores JSON y códigos HTTP.
- [ ] Verificar `password_hash` / `password_verify`.
- [ ] Verificar control de acceso por rol.
- [ ] Revisar CORS/sesiones para uso local + túnel.
- [ ] Crear `README.md` (requisitos, instalación, .env, composer, setup, seed, ejecución local, túnel).
- [ ] Exportar colección Postman (`docs/postman/`).
- [ ] Preparar exportación de colecciones MongoDB (datos semilla).
- [ ] Verificación final end-to-end.
- [ ] **STOP / PRUEBA 7:** usuario hace testeo final. Solo después se commitea/pushea lo aprobado.

---

## 4) Checklist de aceptación (mapeado al instructivo/rúbrica)

### Módulos
- [ ] A. Auth + roles (admin/técnico, usuario final) con password hash.
- [ ] B. CRUD activos + QR generado por activo.
- [ ] C. Lectura QR con dispositivo externo (modalidad 1 y/o 2) precargando ticket / actualizando estado.
- [ ] D. Tickets con comentarios anidados, estados, asignación, SLA automático + semáforo.
- [ ] E. Dashboard con 3 gráficos dinámicos desde agregaciones MongoDB + PDF acta de cierre.

### Entregables
- [ ] Repo Git con commits, `composer.json`, `.env.example`, `README.md`.
- [ ] Colección Postman ejecutable.
- [ ] Exportación MongoDB con >=10 activos y >=15 tickets.
- [ ] (Fuera del código) Informe APA7 y sustentación.

---

## 5) Comandos locales previstos (referencia)
```bash
# Instalar dependencias PHP
composer install

# Copiar entorno
copy .env.example .env   # (Windows) y completar credenciales

# Levantar servidor PHP local (desde la raíz del proyecto)
php -S localhost:8000

# Abrir en navegador
http://localhost:8000/public/index.html

# Setup BD (una vez configurado .env)
php setup/install.php
php setup/seed.php
```

## 6) Notas / riesgos operativos
- Requiere PHP 8.x con extensión `ext-mongodb` habilitada.
- Requiere Composer instalado.
- Si se usa Atlas, la IP local debe estar permitida (o 0.0.0.0/0 temporalmente para pruebas).
- El escáner HID funciona como teclado: el input de búsqueda debe estar enfocado.
- Para modalidad 2 (móvil), el teléfono debe acceder al mismo host (LAN o túnel).
- No subir `.env` real ni `vendor/` al repo.
