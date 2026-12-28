# Pesca mayorista · parser automático y capa del panorama territorial

**Estado (2026-12-27).** El parser, la API, la capa del mapa y el bloque del
dashboard están implementados. Las migraciones `111_pesca_mayorista` y
`112_pesca_mayorista_mercado` están **aplicadas en Neon** y la carga inicial se
ejecutó: 804 436 filas leídas, 55 052 grupos mensuales, 55 090 grupos por
mercado, 96 meses (2019-01 … 2026-12), datos al 2026-12-24 (ver
[`migraciones-neon-estado.md`](migraciones-neon-estado.md) §2.2).

## 1 · Qué hace

El día **29 de cada mes** descarga el reporte público de precios y volúmenes de
pesca mayorista:

```text
https://drive.usercontent.google.com/download?id=1M8-jfB6yrtK5b6UL7HIubNqy5kcLa8U7&export=download&authuser=0
```

Lo recorre en streaming (la hoja `Mayoristas` descomprime a ~580 MB con ~800 000
filas), agrega por `(departamento, especie, año, mes)` y reemplaza en la base
los meses que trae el reporte. El resultado se muestra en `/mapa` («Gestión
territorial») como una capa opcional con dos modos:

- **Distribución**: volumen por departamento del mes elegido y variación frente
  al mes anterior.
- **Precio medio**: precio medio ponderado por volumen de una o varias especies
  seleccionadas, con su variación frente al mes anterior.

La interfaz declara siempre el **origen del dato**: último día con registro y
mes del reporte (p. ej. «Datos al 24/12/2026 · Diciembre 2026»).

## 2 · Piezas

| Pieza | Archivo |
| ----- | ------- |
| Lector `.xlsx` en streaming (ZIP + OOXML, sin dependencias) | `lib/pesca/xlsx.ts` |
| Agregado por departamento/especie/mes | `lib/pesca/agregados.ts` |
| Descarga de Google Drive (maneja la página de confirmación) | `lib/pesca/descarga.ts` |
| Orquestación: descarga → parseo → upsert → bitácora | `lib/pesca/sync.ts` |
| Lectura para la API | `lib/db/repos/pesca.ts` |
| `GET /api/v1/pesca/mayorista` | `app/api/v1/pesca/mayorista/route.ts` |
| `GET|POST /api/v1/pesca/sincronizar` | `app/api/v1/pesca/sincronizar/route.ts` |
| Script para cron del sistema | `scripts/pesca_mayorista_sync.ts` |
| Migración del agregado mensual | `migration/111_pesca_mayorista.sql` |
| Migración del agregado por mercado | `migration/112_pesca_mayorista_mercado.sql` |
| Capa del mapa | `angular/src/app/features/mapa/pesca-mayorista.service.ts`, `pesca.agregados.ts`, `mapa.page.*` |
| Bloque del dashboard analítico | `angular/src/app/features/dashboard/dashboard.pesca.ts`, `dashboard.page.*`, `app/api/v1/pesca/dashboard/route.ts` |

## 3 · Modelo de datos

`pesca.mayorista_mensual` — una fila por `(departamento, especie, año, mes)`:

| Columna | Qué guarda |
| ------- | ---------- |
| `departamento`, `codigo_departamento` | Nombre y código del reporte (`PE-LAM`). |
| `region_ubigeo` | Ubigeo INEI de dos dígitos resuelto contra `territorio.region`; `NULL` si no casa (no se inventa). |
| `especie`, `clasificacion`, `ambito` | Tal como vienen en el reporte. |
| `anio`, `mes` | Período. |
| `volumen_kg` | Suma de `Volumen_kg`. |
| `precio_prom_ponderado` | Media de `Precio_prom` ponderada por volumen (respaldo: media simple). |
| `precio_prom_simple`, `precio_min`, `precio_max` | Estadísticos del grupo. |
| `registros`, `dias_con_dato`, `ultimo_dia` | Cobertura y origen del dato. |
| `actualizado_en` | Última sincronización que escribió la fila. |

`pesca.mayorista_mercado_mensual` — una fila por
`(departamento, mercado, especie, año, mes)`, con las mismas métricas más
`mercado` y `lugar_procedencia`. Alimenta la tabla de precios por mercado del
dashboard analítico.

`pesca.mayorista_sincronizacion` — bitácora de cada corrida (`ok`/`error`,
filas leídas/agregadas, meses, `origen_dia`, duración, error).

Las filas con `Especie = 'Sin actividad'` (marcadores de mercado sin operación,
volumen y precios en 0) se descartan en el parser y no llegan a la tabla.

## 4 · Ejecución

### 4.1 Manual

Las migraciones `111` y `112` ya se aplicaron en Neon el 27/12/2026 y la carga
inicial se ejecutó. Para una recarga manual:

```bash
# Sólo lee y agrega; no escribe en la base
npm run pesca:sync:dry

# Escribe en la base (usa NEON_OWNER_URL, DATABASE_URL o APP_DATABASE_URL)
npm run pesca:sync

# Con archivo local o DSN explícito
node --experimental-strip-types scripts/pesca_mayorista_sync.ts \
  --archivo=/ruta/pesca_mayorista.xlsx --dsn=postgresql://…
```

Si se reconstruye la base, hay que aplicar las dos migraciones antes de
sincronizar:

```bash
node scripts/_aplicar_migraciones.mjs neon \
  migration/111_pesca_mayorista.sql \
  migration/112_pesca_mayorista_mercado.sql
```

La sincronización exige ambas tablas: si falta la `112`, falla con un mensaje
accionable en vez de cargar sólo la mitad.

La corrida es idempotente: el reporte es una foto completa de la serie y cada
sincronización reemplaza los meses que trae dentro de una transacción. Si la
descarga o el parseo fallan, no se toca la base y se anota el error en la
bitácora.

### 4.2 Vercel Cron

`vercel.json` programa:

```json
{ "path": "/api/v1/pesca/sincronizar", "schedule": "0 6 29 * *" }
```

06:00 UTC = 01:00 en America/Lima. Vercel envía
`Authorization: Bearer $CRON_SECRET`; hay que definir `CRON_SECRET` en el
proyecto (ver `.env.example`). Sin `CRON_SECRET`, la ruta sólo acepta una sesión
con rol `administrador`.

La ruta además comprueba que en America/Lima sea día 29 cuando la petición viene
del cron (`x-vercel-cron`); `?forzar=1` salta la guarda. La función declara
`maxDuration = 300` porque descargar (~70 MB) y parsear (~800 000 filas) supera
el límite por defecto.

> Si el plan de Vercel no admite una expresión mensual, se puede cambiar el
> cron a diario (`0 6 * * *`): la guarda de día 29 evita descargas fuera de
> fecha.

### 4.3 Cron del sistema (alternativa sin Vercel)

```cron
0 6 29 * * cd /ruta/al/repo && node --experimental-strip-types scripts/pesca_mayorista_sync.ts >> /var/log/avisa-pesca.log 2>&1
```

## 5 · API

### `GET /api/v1/pesca/mayorista`

Parámetros:

| Parámetro | Valores | Notas |
| --------- | ------- | ----- |
| `modo` | `distribucion` (defecto) \| `precios` | En `precios` se filtra por especies. |
| `anio`, `mes` | enteros | Opcionales; por defecto el período más reciente. Deben ir juntos. |
| `especies` | `Pota,Bonito` o `especie=Pota&especie=Bonito` | Sólo en `modo=precios`. Si no se envía ninguna, `items` viene vacío y el catálogo permite elegir. |

Respuesta (resumida):

```json
{
  "modo": "distribucion",
  "periodo": { "anio": 2026, "mes": 12, "anterior": { "anio": 2026, "mes": 11 } },
  "origen": { "dia": "2026-12-24", "mes": "2026-12", "actualizadoEn": "…", "ultimaSincronizacion": "…" },
  "items": [
    {
      "departamento": "Lambayeque",
      "regionUbigeo": "14",
      "volumenKg": 123456.7,
      "volumenKgAnterior": 110000,
      "precioProm": 5.2,
      "precioPromAnterior": 4.8,
      "variacionVolumenPct": 12.2,
      "variacionPrecioPct": 8.3,
      "registros": 100,
      "ultimoDia": "2026-12-24",
      "especies": 12
    }
  ],
  "especiesSeleccionadas": [],
  "catalogo": { "periodos": [ … ], "especies": [ … ] },
  "total": 13,
  "generadoEn": "…"
}
```

La variación se calcula contra el mes calendario anterior; si no hay dato
anterior queda `null`. El mes en curso suele venir parcial (el reporte llega
hasta el día 24 o similar): por eso la interfaz muestra el **origen día** y no
presenta la variación como si ambos meses estuvieran completos.

### `GET|POST /api/v1/pesca/sincronizar`

Ejecuta la sincronización y devuelve el resumen (`filasLeidas`,
`filasAgregadas`, `filasAgregadasMercado`, `meses`, `mesMin`, `mesMax`,
`origenDia`, `duracionMs`). Autorización: `Authorization: Bearer $CRON_SECRET` o
sesión `administrador`.

### `GET /api/v1/pesca/dashboard`

Alimenta el bloque «Precios de pesca mayorista» del dashboard analítico.
Parámetros: `desde`, `hasta` (`aaaa-mm-dd`), `regiones` (coma-separadas; alias
`region`), `tipos` (coma-separados), `especies` (coma-separadas) y
`limiteEspecies`. Devuelve en una sola lectura:

- `pills`: precio promedio, mínimo y máximo del último mes de la ventana por
  región y especie estratégica (con respaldo por volumen si la región no tiene
  especies declaradas en el informe).
- `historico`: serie mensual por especie con línea nacional y una por región.
- `mercados`: precios del último mes por mercado (tabla 112).
- `catalogo`: especies, tipos, regiones y mercados disponibles.

Si falta la migración 112, el resto responde y `mercadoDisponible` queda `false`.

## 6 · Capa en `/mapa`

En el panel «Capas opcionales» del panorama territorial, la fila **Pesca
mayorista** enciende la capa. Al encenderla:

- El coroplético de regiones se pinta con el volumen (escala secuencial
  logarítmica) o con la variación vs mes anterior (escala divergente rojo↔verde).
- El selector de modo alterna entre **Distribución** y **Precio medio**.
- En **Precio medio** se elige una o varias especies (buscador + casillas); el
  mapa pinta el precio medio ponderado por volumen de esas especies.
- El selector de mes permite consultar cualquier período del catálogo.
- La leyenda, la lista de departamentos y el tooltip de cada región muestran las
  cifras; el encabezado del panel declara «Datos al dd/mm/aaaa · Mes aaaa».
- Al encender un coroplético de casos (alertas o manifiestos), la capa de pesca
  se apaga para que no compitan dos rellenos sobre el mismo polígono.

## 7 · Bloque en el Dashboard analítico

El dashboard (`/dashboard`) incorpora la sección **Precios de pesca mayorista**,
sujeta al mismo filtro que el resto de la ventana:

- **Ventana de fechas**: por defecto los **últimos tres meses** (atajo «Últimos 3
  meses»); se puede ampliar a 12 meses, 5 años o todo el registro.
- **Regiones**: por defecto las del sectorista elegido en la cabecera («Ámbito»);
  el selector de regiones permite acotar o ampliar.
- **Pastillas por región**: precio promedio, mínimo y máximo del último mes de la
  ventana para las especies estratégicas de cada región del sectorista.
- **Histórico**: una rejilla de gráficos de líneas, uno por especie, con una
  línea nacional y una línea de color por región (leyenda arriba). Incluye
  conmutadores por tipo de producto y un multiselect de especies (por defecto
  todas).
- **Precios por mercado**: tabla con mercado, región, especie, precio promedio,
  mínimo, máximo y fecha, con filtro por mercado.

La sección usa `GET /api/v1/pesca/dashboard` y declara «sin dato» cuando la
ventana o las regiones no tienen registros; no rellena huecos con ceros.
