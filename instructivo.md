# PROYECTO FECHA DE REVISION: 17-12-2026
## FECHA DE EXAMEN CONJUNTO: 15-12-2026
### ENTREGA DE NOTAS: 21-12-2026

Grupos de 2 personas: MAXIMO, Si alguien queda afuera hace solo, no se permite mas de 2 personas

# Mesa de Ayuda (HelpDesk) y Gestión de Tickets TI con SLA e Identificación por Código QR

## 1. Contexto y Problemática

El departamento de Soporte Técnico de la ESPEU enfrenta retrasos en la atención de incidencias debido al registro manual de fallas, la falta de trazabilidad sobre el historial de cada equipo de cómputo y la ausencia de métricas para medir los tiempos de respuesta (SLA — Service Level Agreement).

Se requiere desarrollar una aplicación web que centralice la gestión de tickets de soporte, automatice la identificación de equipos mediante códigos QR leidos desde un dispositivo externo y ofrezca un tablero analítico en tiempo real para la toma de decisiones.

## 2. Objetivos del Proyecto

* **Objetivo General:** Diseñar e implementar un sistema web de Mesa de Ayuda (HelpDesk) basado en arquitectura cliente-servidor con API REST en PHP, base de datos NoSQL en MongoDB, gestión de dependencias con Composer, visualización de datos estadísticos y lectura de códigos QR mediante un dispositivo externo.

* **Objetivos Específicos:**
1. Modelar colecciones NoSQL en MongoDB aprovechando documentos anidados para el historial de comentarios y seguimiento de estados.
2. Construir una API RESTful segura en PHP que intercambie datos exclusivamente en formato JSON respetando los verbos HTTP y códigos de estado estándar.
3. Integrar la generación y lectura de códigos QR para agilizar la apertura y consulta de tickets asociados a un activo físico.
4. Desarrollar un dashboard gerencial con gráficos dinámicos y exportación de actas de cierre en PDF.

* **3. Stack Tecnológico Obligatorio**

| Capa / Componente | Tecnología Requerida |
|---|---|
| Backend y API | PHP 8.x (arquitectura modular / RESTful) |
| Base de Datos | MongoDB (local o MongoDB Atlas) |
| Gestor de Dependencias | Composer (mongodb/mongodb, dompdf/dompdf, endroid/qr-code o chillerlan/php-qrcode, vlucas/phpdotenv) |
| Intercambio de Datos | JSON (application/json) |
| Frontend | HTML5, CSS3, Bootstrap 5, JavaScript (Fetch API) |
| Visualización de Datos | Chart.js o ApexCharts |
| Hardware / Dispositivo Externo | Lector óptico de códigos QR (USB/Bluetooth) o cámara de teléfono inteligente/tablet conectado a la misma red local |

## Requerimientos Funcionales

### Módulo A: Autenticación y Roles

* Inicio de sesión con contraseñas cifradas (password_hash / password_verify)
* Dos roles mínimos: **Administrador / Técnico** (atiende tickets, gestiona activos, ve métricas) y **Usuario Final** (reporta incidencias y consulta el estado de sus tickets).

### Módulo B: Gestión de Activos TI y Generación de QR

* CRUD de equipos tecnológicos (laptops, proyectores, impresoras, switches) almacenados en la colección activos.
* Generación automática de una etiqueta con **código QR** por cada equipo (usando Composer con endroid/qr-code o chillerlan/php-qrcode) que contenga el identificador único del activo (ej. ACT-LAB01-045 o la URL directa de consulta).

### Módulo C: Lectura de Código QR con Dispositivo Externo (Requisito Clave)

El sistema debe demostrar en la sustentación la lectura real de un código QR físico (impreso o en pantalla secundaria) utilizando **una de las siguientes dos modalidades**:

1. **Modalidad 1 — Escáner Óptico Externo (USB / Bluetooth):** El escáner opera en modo teclado (HID). Al escanear la etiqueta QR en el campo de búsqueda rápida del sistema, captura el código, ¿dispara automáticamente una petición GET /api/activos.php? código=ACT-... y abre el formulario de creación de ticket precargado con los datos del equipo y su historial de fallas previas.
2. **Modalidad 2 — Dispositivo Móvil Externo (Smartphone / Tablet):** El técnico escanea el QR del equipo desde su celular conectado a la misma red Wi-Fi (mediante una vista móvil con la librería html5-qrcode o la cámara nativa). El dispositivo envía una petición a la API en el servidor PHP, permitiendo levantar una incidencia en sitio o cambiar el estado del ticket a **En Proceso** sin regresar al escritorio.

### Módulo D: Gestión de Tickets y Control de SLA

* Creación, asignación a técnicos, cambio de estado (Abierto, En Proceso, Resuelto, Cerrado) y registro de **comentarios anidados** dentro del mismo documento del ticket en MongoDB.
* Cálculo automático de **SLA** según la prioridad asignada:
  * Crítica: 2 horas.
  * Alta: 4 horas.
  * Media: 12 horas.
  * Baja: 24 horas.
* Alerta visual (semáforo: verde, amarillo, rojo) indicando si el ticket está dentro del tiempo, próximo a vencer o con SLA incumplido.

### Módulo E: Dashboard Analítico y Reportes

* Panel de control alimentado por endpoints de agregación de MongoDB (aggregate) que devuelven JSON para renderizar al menos 3 gráficos interactivos:
1. Gráfico de Dona: Distribución de tickets por estado.
2. Gráfico de Barras: Carga de tickets atendidos por técnico.
3. Gráfico de Líneas o Barras Agrupadas: Porcentaje de cumplimiento vs. incumplimiento de SLA por semana/mes.
* Botón para descargar el Acta de Cierre de Ticket en PDF (generada con dompdf/dompdf), incluyendo el código QR del equipo, el historial de comentarios y la firma digital/espacio de conformidad.

## Entregables del Proyecto

1. Repositorio en GitHub con historial de commits, archivo composer.json, .env.example y README.md con instrucciones de despliegue.
2. Informe Técnico: en normas APA7, donde se evidenciará: portada, índice páginas, tablas, gráficos, objetivos, marco teórico, desarrollo, conclusiones, recomendaciones, referencias, anexos.
3. Exportación de colecciones de MongoDB con datos semilla (mínimo 10 activos y 15 tickets).
4. Sustentación en vivo demostrando el flujo completo, incluida la lectura física del código QR con el dispositivo externo en clases.

| Criterio de Evaluación | Excelente (100%) | Satisfactorio (75%) | En Desarrollo (50%) | Insuficiente (0% - 25%) | Puntaje Máx. |
|---|---|---|---|---|---|
| 1. Modelado y Consultas en MongoDB | Colecciones bien diseñadas, uso correcto de documentos anidados (comentarios) y Aggregation Pipelines para estadísticas. | Colecciones funcionales y CRUD completo, pero cálculos estadísticos hechos manualmente en PHP en lugar de agregaciones. | Uso básico de MongoDB sin aprovechar documentos anidados; estructura rígida o con errores menores. | No logra conectar con MongoDB o la persistencia falla en las operaciones básicas. | 20 pts |
| 2. API REST en PHP y Formato JSON | Endpoints limpios, uso correcto de verbos HTTP (GET, POST, PUT/PATCH, DELETE), códigos de estado (200, 201, 400, 401, 404) y validación de JSON. | API funcional en JSON, pero con códigos HTTP genéricos (siempre 200) o validaciones incompletas. | Mezcla lógica HTML con JSON en los endpoints o presenta fallos al actualizar/eliminar registros. | La API no responde en JSON o falla al ser consumida desde Postman/Frontend. | 20 pts |
| 3. Integración con Composer y Reportes PDF | composer.json limpio, librerías instaladas correctamente (mongodb, dompdf, librería QR) y PDF profesional con datos del ticket. | Dependencias funcionando, pero el PDF tiene formato básico o faltan datos del historial de comentarios. | Errores de configuración en composer.json o el PDF solo genera texto plano sin estructura. | No utiliza Composer o no genera el reporte en PDF. | 15 pts |
| 4. Lectura de Código QR con Dispositivo Externo | Genera el QR por activo y el dispositivo externo (escáner o móvil) lo lee en vivo, consultando la API y precargando el ticket sin errores. | Lee el QR con dispositivo externo y muestra el código, pero requiere pasos manuales adicionales para abrir el ticket. | Genera el código QR pero la lectura externa falla o solo se simula pegando el texto manualmente. | No implementa generación ni lectura de códigos QR. | 20 pts |
| 5. Dashboard Analítico (Gráficos) y Lógica SLA | 3+ gráficos interactivos alimentados dinámicamente por JSON desde MongoDB y cálculo exacto de SLA con alertas visuales. | 2 gráficos funcionales y cálculo de SLA operativo, con detalles menores de actualización o diseño. | Gráficos con datos estáticos (quemados en JS) o lógica de SLA incompleta. | No presenta gráficos o el dashboard no carga datos reales. | 15 pts |
| 6. Documentación. Postman y Sustentación | Repositorio ordenado, colección Postman ejecutable, README.md claro y dominio técnico sólido durante la defensa. | Entrega completa con documentación básica y explicación adecuada del código. | Falta la colección de Postman o el README.md; respuestas imprecisas en la defensa. | No presenta documentación ni logra explicar el funcionamiento del código. | 10 pts |