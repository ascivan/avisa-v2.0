-- =============================================================================
--  96 · Etiquetas editables de catálogos de Compromisos
--
--  Por qué existe
--  --------------
--  El rol Administrador puede editar las etiquetas de los catálogos del módulo
--  de Compromisos sin alterar sus códigos internos. `cat_prioridades_alerta` y
--  `cat_estados_compromiso` sólo tenían `codigo`; se añade `nombre` como
--  etiqueta editable y se conserva `codigo` intacto.
--
--  Qué cambia
--  ----------
--  · `core.cat_prioridades_alerta.nombre` (texto, opcional).
--  · `core.cat_estados_compromiso.nombre` (texto, opcional).
--  · Se rellenan las etiquetas iniciales a partir del código legible.
--
--  Reglas
--  ------
--  · ADITIVA e IDEMPOTENTE.
--  · No modifica códigos ni datos de negocio.
-- =============================================================================

BEGIN;

ALTER TABLE core.cat_prioridades_alerta
    ADD COLUMN IF NOT EXISTS nombre VARCHAR(80);

UPDATE core.cat_prioridades_alerta
   SET nombre = replace(codigo, '_', ' ')
 WHERE nombre IS NULL;

ALTER TABLE core.cat_estados_compromiso
    ADD COLUMN IF NOT EXISTS nombre VARCHAR(80);

UPDATE core.cat_estados_compromiso
   SET nombre = replace(codigo, '_', ' ')
 WHERE nombre IS NULL;

COMMENT ON COLUMN core.cat_prioridades_alerta.nombre IS
    'Etiqueta editable por el Administrador; el código interno no cambia.';
COMMENT ON COLUMN core.cat_estados_compromiso.nombre IS
    'Etiqueta editable por el Administrador; el código interno no cambia.';

-- Catálogos que antes eran CHECK en core.compromisos: se crean como tablas
-- para que el Administrador pueda editar la etiqueta sin tocar el código.
CREATE TABLE IF NOT EXISTS core.cat_tipos_compromiso (
    id     SMALLINT PRIMARY KEY,
    codigo VARCHAR(20) NOT NULL UNIQUE,
    nombre VARCHAR(80) NOT NULL
);
INSERT INTO core.cat_tipos_compromiso (id, codigo, nombre) VALUES
    (1, 'Actividad', 'Actividad'),
    (2, 'PIP', 'PIP')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS core.cat_niveles_gobierno (
    id     SMALLINT PRIMARY KEY,
    codigo VARCHAR(30) NOT NULL UNIQUE,
    nombre VARCHAR(80) NOT NULL
);
INSERT INTO core.cat_niveles_gobierno (id, codigo, nombre) VALUES
    (1, 'Nacional', 'Nacional'),
    (2, 'Regional', 'Regional'),
    (3, 'Local', 'Local'),
    (4, 'Empresa', 'Empresa'),
    (5, 'Sociedad_Civil', 'Sociedad Civil')
ON CONFLICT DO NOTHING;

INSERT INTO core.migracion_log (clave)
VALUES ('96_catalogos_compromisos')
ON CONFLICT (clave) DO NOTHING;

COMMIT;
