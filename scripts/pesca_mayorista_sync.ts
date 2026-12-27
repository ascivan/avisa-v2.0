#!/usr/bin/env node
/**
 * Sincroniza el reporte de pesca mayorista desde Google Drive.
 *
 * USO
 *   node --experimental-strip-types scripts/pesca_mayorista_sync.ts
 *   node --experimental-strip-types scripts/pesca_mayorista_sync.ts --dry-run
 *   node --experimental-strip-types scripts/pesca_mayorista_sync.ts --archivo=/ruta/pesca_mayorista.xlsx
 *   node --experimental-strip-types scripts/pesca_mayorista_sync.ts --dsn=postgresql://…
 *
 * CRON DEL SISTEMA (día 29 de cada mes, 01:00 en Lima)
 *   0 6 29 * * cd /ruta/al/repo && node --experimental-strip-types scripts/pesca_mayorista_sync.ts >> /var/log/avisa-pesca.log 2>&1
 *
 * El DSN sale de `--dsn`, luego `NEON_OWNER_URL`, `DATABASE_URL` y
 * `APP_DATABASE_URL`. La escritura exige que las migraciones 111 y 112 estén
 * aplicadas. Sin `--dry-run` escribe en una transacción y reemplaza los meses
 * que trae el reporte; si la descarga o el parseo fallan no toca la base.
 */

import { sincronizarPescaMayorista } from "../lib/pesca/sync.ts";

try {
  process.loadEnvFile(".env");
} catch {
  // Sin .env se usan las variables ya exportadas; --dsn sigue disponible.
}

type Opciones = {
  archivo: string | null;
  dsn: string | null;
  dryRun: boolean;
  ayuda: boolean;
};

function leerOpciones(): Opciones {
  const opciones: Opciones = {
    archivo: null,
    dsn: null,
    dryRun: false,
    ayuda: false,
  };
  for (const arg of process.argv.slice(2)) {
    if (arg === "--dry-run" || arg === "--simulacion") {
      opciones.dryRun = true;
    } else if (arg === "--help" || arg === "-h") {
      opciones.ayuda = true;
    } else if (arg.startsWith("--archivo=")) {
      opciones.archivo = arg.slice("--archivo=".length).trim() || null;
    } else if (arg.startsWith("--dsn=")) {
      opciones.dsn = arg.slice("--dsn=".length).trim() || null;
    } else {
      throw new Error(`Argumento desconocido: ${arg}`);
    }
  }
  return opciones;
}

function uso(): void {
  console.log(`Uso: node --experimental-strip-types scripts/pesca_mayorista_sync.ts [opciones]

Opciones:
  --dry-run           Descarga y agrega, pero no escribe en la base.
  --archivo=RUTA      Usa un .xlsx local en vez de descargar de Google Drive.
  --dsn=URL           DSN explícito; si no, NEON_OWNER_URL, DATABASE_URL o APP_DATABASE_URL.
  -h, --help          Esta ayuda.

Descarga el reporte de pesca mayorista, lo agrega por departamento/especie/mes
y reemplaza en la base los meses que trae. El cron de Vercel apunta a
/api/v1/pesca/sincronizar el día 29; este script es la alternativa para un cron
del sistema.`);
}

async function principal(): Promise<void> {
  const opciones = leerOpciones();
  if (opciones.ayuda) {
    uso();
    return;
  }

  const resumen = await sincronizarPescaMayorista({
    archivo: opciones.archivo ?? undefined,
    dsn: opciones.dsn ?? undefined,
    dryRun: opciones.dryRun,
    log: (mensaje) => console.log(`[pesca-sync] ${mensaje}`),
  });

  console.log(
    JSON.stringify(
      {
        ok: resumen.ok,
        dryRun: resumen.dryRun,
        origen: resumen.origen,
        archivoBytes: resumen.archivoBytes,
        filasLeidas: resumen.filasLeidas,
        filasDescartadas: resumen.filasDescartadas,
        filasAgregadas: resumen.filasAgregadas,
        filasAgregadasMercado: resumen.filasAgregadasMercado,
        meses: resumen.meses,
        mesMin: resumen.mesMin,
        mesMax: resumen.mesMax,
        origenDia: resumen.origenDia,
        duracionMs: resumen.duracionMs,
      },
      null,
      2,
    ),
  );
}

principal().catch((error: unknown) => {
  console.error(
    `[pesca-sync] ERROR: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
