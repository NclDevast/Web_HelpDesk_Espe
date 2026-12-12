# Diccionario de SLA y KPIs (HelpDesk TI)

Referencia corta para el cálculo de SLA y el semáforo del sistema. Los tiempos de **resolución** cumplen el instructivo; los de **primera respuesta** se incluyen como KPI de gestión (credibilidad operativa).

## 1) Diccionario SLA por prioridad

| Prioridad | Definición (ejemplo) | 1ra respuesta (KPI) | Resolución (SLA objetivo) | Umbral "Por vencer" (ámbar) | Incumplido (rojo) |
|---|---|---:|---:|---:|---|
| Crítica | Servicio caído / afecta a toda un aula o red | 15 min | 2 h | queda <= 20% del tiempo SLA | supera la hora límite |
| Alta | Falla grave con impacto alto en un usuario/área | 30 min | 4 h | queda <= 20% del tiempo SLA | supera la hora límite |
| Media | Incidencia con impacto moderado / hay alternativa | 2 h | 12 h | queda <= 20% del tiempo SLA | supera la hora límite |
| Baja | Solicitud menor / mantenimiento / mejora | 4 h | 24 h | queda <= 20% del tiempo SLA | supera la hora límite |

## 2) KPIs del tablero (definición)

| KPI | Fórmula / definición | Uso |
|---|---|---|
| % Cumplimiento SLA | (tickets resueltos/cerrados dentro de SLA / tickets resueltos/cerrados con SLA aplicable) * 100 | Gráfico SLA por periodo |
| % Incumplimiento SLA | 100 - % Cumplimiento SLA | Gráfico SLA por periodo |
| Tickets por estado | Conteo de tickets agrupados por estado | Gráfico dona |
| Tickets por técnico | Conteo de tickets atendidos (asignados/resueltos/cerrados) por técnico | Gráfico barras |
| Backlog abierto | Tickets en estado `abierto` + `en_proceso` | KPI tarjeta |
| Tickets vencidos | Tickets no cerrados cuyo `now > fecha_limite_sla` | KPI tarjeta / alerta |

## 3) Reglas de semáforo (implementación)

- **Verde (En tiempo):** ticket abierto/en proceso y el tiempo restante es > 20% del SLA.
- **Ámbar (Por vencer):** ticket abierto/en proceso y el tiempo restante es <= 20% del SLA y > 0.
- **Rojo (Vencido):** ticket abierto/en proceso y `now >= fecha_limite_sla`.
- **Cerrado/Resuelto dentro de SLA:** `fecha_resolucion` (o cierre) <= `fecha_limite_sla`.
- **Cerrado/Resuelto fuera de SLA:** `fecha_resolucion` (o cierre) > `fecha_limite_sla`.

> Nota: Para el proyecto académico, el SLA principal se calcula con la **hora de resolución/cierre** frente a `fecha_limite_sla` (definida al crear el ticket según prioridad). La "1ra respuesta" queda como KPI de referencia.
