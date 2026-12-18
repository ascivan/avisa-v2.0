#!/usr/bin/env python3
"""Exporta core.actores + PII descifrada a CSV.

Variables de entorno obligatorias:
  PGHOST, PGDATABASE, PGUSER, PGPASSWORD, APP_CRYPTO_KEY
Opcionales:
  PGSSLMODE (por defecto require), PGCHANNELBINDING (por defecto require)

Uso:
  python3 scripts/exportar_actores_pii.py --test
  python3 scripts/exportar_actores_pii.py --out actores_pii.csv

El CSV contiene datos personales: trátalo como confidencial.
Cada llamada a core.actor_datos_personales_descifrar queda auditada en
audit.datos_personales_acceso.
"""

from __future__ import annotations

import argparse
import csv
import os
import sys

import psycopg2


FUNCION_SQL = """
CREATE OR REPLACE FUNCTION pg_temp.exportar_pii(p_motivo text)
RETURNS TABLE (
    actor_uid uuid,
    codigo_legado text,
    nombre_actual text,
    naturaleza text,
    tipo_actor_id integer,
    rol_actor_id integer,
    nivel_clasificacion smallint,
    activo boolean,
    telefono_contacto_actor text,
    email_contacto_actor text,
    tiene_ficha boolean,
    telefono_contacto_ficha text,
    telefono_raw_ficha text,
    telefono_alt_ficha text,
    dni_plano_legacy text,
    email_plano_legacy text,
    dni text,
    email text,
    telefono text,
    descifrado_ok boolean,
    error_descifrado text
)
LANGUAGE plpgsql
AS $$
DECLARE
    r record;
    v_dni text;
    v_email text;
    v_telefono text;
    v_ok boolean;
    v_error text;
BEGIN
    FOR r IN
        SELECT a.actor_uid, a.codigo_legado, a.nombre_actual, a.naturaleza,
               a.tipo_actor_id, a.rol_actor_id, a.nivel_clasificacion, a.activo,
               a.telefono_contacto, a.email_contacto,
               (d.actor_uid IS NOT NULL) AS tiene_ficha,
               d.telefono_contacto, d.telefono_raw, d.telefono_alt, d.dni, d.email
          FROM core.actores a
          LEFT JOIN core.actor_datos_personales d ON d.actor_uid = a.actor_uid
         ORDER BY a.nombre_actual
    LOOP
        v_dni := NULL;
        v_email := NULL;
        v_telefono := NULL;
        v_ok := false;
        v_error := NULL;
        IF r.tiene_ficha THEN
            BEGIN
                SELECT p.dni, p.email, p.telefono
                  INTO v_dni, v_email, v_telefono
                  FROM core.actor_datos_personales_descifrar(r.actor_uid, p_motivo) p;
                v_ok := true;
            EXCEPTION WHEN OTHERS THEN
                v_error := SQLERRM;
            END;
        END IF;
        actor_uid := r.actor_uid;
        codigo_legado := r.codigo_legado;
        nombre_actual := r.nombre_actual;
        naturaleza := r.naturaleza;
        tipo_actor_id := r.tipo_actor_id;
        rol_actor_id := r.rol_actor_id;
        nivel_clasificacion := r.nivel_clasificacion;
        activo := r.activo;
        telefono_contacto_actor := r.telefono_contacto;
        email_contacto_actor := r.email_contacto;
        tiene_ficha := r.tiene_ficha;
        telefono_contacto_ficha := r.telefono_contacto;
        telefono_raw_ficha := r.telefono_raw;
        telefono_alt_ficha := r.telefono_alt;
        dni_plano_legacy := r.dni;
        email_plano_legacy := r.email;
        dni := v_dni;
        email := v_email;
        telefono := v_telefono;
        descifrado_ok := v_ok;
        error_descifrado := v_error;
        RETURN NEXT;
    END LOOP;
END;
$$;
"""


def env(nombre: str, defecto: str | None = None) -> str:
    valor = os.environ.get(nombre, defecto)
    if valor is None or valor == "":
        raise SystemExit(f"Falta la variable de entorno {nombre}")
    return valor


def conectar():
    return psycopg2.connect(
        host=env("PGHOST"),
        dbname=env("PGDATABASE"),
        user=env("PGUSER"),
        password=env("PGPASSWORD"),
        sslmode=os.environ.get("PGSSLMODE", "require"),
        channel_binding=os.environ.get("PGCHANNELBINDING", "require"),
        connect_timeout=20,
    )


def fijar_sesion(cur, rol: str, clave: str, origen: str) -> None:
    cur.execute(
        "select set_config('app.rol_codigo', %s, true),"
        "       set_config('app.crypto_key', %s, true),"
        "       set_config('app.p9_origen', %s, true)",
        (rol, clave, origen),
    )


def probar(conn, rol: str, clave: str) -> int:
    cur = conn.cursor()
    fijar_sesion(cur, rol, clave, "prueba-clave")
    cur.execute("select core.rol_actual(), core.clasificacion_max()")
    actual, nivel = cur.fetchone()
    print(f"rol={actual!r} nivel={nivel}")
    if nivel != 3:
        print("ERROR: el rol no tiene clasificacion 3", file=sys.stderr)
        conn.rollback()
        return 1

    cur.execute(
        """
        select dni is not null, email is not null, telefono is not null
          from core.actor_datos_personales_descifrar(
            (select actor_uid
               from core.actor_datos_personales
              where dni_cifrado is not null
              limit 1),
            'Prueba de clave')
        """
    )
    fila = cur.fetchone()
    print(f"descifrado: tiene_dni={fila[0]} tiene_email={fila[1]} tiene_telefono={fila[2]}")
    conn.rollback()
    return 0


def exportar(conn, rol: str, clave: str, motivo: str, salida: str) -> int:
    cur = conn.cursor()
    fijar_sesion(cur, rol, clave, "exportacion-pii")
    cur.execute(FUNCION_SQL)
    cur.execute("SELECT * FROM pg_temp.exportar_pii(%s)", (motivo,))
    columnas = [d[0] for d in cur.description]
    filas = cur.fetchall()

    with open(salida, "w", newline="", encoding="utf-8") as fh:
        escritor = csv.writer(fh)
        escritor.writerow(columnas)
        escritor.writerows(filas)

    conn.commit()

    idx = {c: i for i, c in enumerate(columnas)}
    ok = sum(1 for f in filas if f[idx["descifrado_ok"]])
    fallos = [f for f in filas if f[idx["tiene_ficha"]] and not f[idx["descifrado_ok"]]]
    con_dni = sum(1 for f in filas if f[idx["dni"]])
    con_tel = sum(1 for f in filas if f[idx["telefono"]])
    con_email = sum(1 for f in filas if f[idx["email"]])
    print(f"{len(filas)} filas -> {salida}")
    print(f"descifradas: {ok} | fallidas: {len(fallos)}")
    print(f"con dni: {con_dni} | con telefono: {con_tel} | con email: {con_email}")
    for f in fallos:
        print(
            f"  fallo: {f[idx['codigo_legado']] or '(sin codigo)'} | "
            f"{f[idx['nombre_actual']]} | {f[idx['error_descifrado']]}"
        )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--test", action="store_true", help="solo prueba conexión, rol y clave")
    parser.add_argument("--out", default="actores_pii.csv", help="CSV de salida")
    parser.add_argument("--rol", default="sectorista", help="app.rol_codigo (nivel 3)")
    parser.add_argument(
        "--motivo",
        default="Exportación de directorio con PII - solicitud autorizada",
        help="motivo auditado del descifrado",
    )
    args = parser.parse_args()

    clave = env("APP_CRYPTO_KEY")
    conn = conectar()
    try:
        if args.test:
            return probar(conn, args.rol, clave)
        return exportar(conn, args.rol, clave, args.motivo, args.out)
    except psycopg2.Error as exc:
        conn.rollback()
        print(f"ERROR: {str(exc).splitlines()[0]}", file=sys.stderr)
        return 1
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
