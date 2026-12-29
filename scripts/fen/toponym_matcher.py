"""Toponym matcher for the DEE-FEN normalization stage (stdlib only).

Ports the toponym-resolution algorithm from ``scripts/alcaldes_a_df.py`` so the
FEN pipeline can canonicalize ``(departamento, provincia, distrito)`` triples
against the INEI ubigeo master (``gis/ubigeo_inei_2025.csv``) and the editable
corrections in ``scripts/toponimos.json``.

The matcher never invents a match when the evidence is ambiguous: it returns the
original value together with a ``motivo`` explaining what happened.
"""

from __future__ import annotations

import csv
import json
import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from difflib import SequenceMatcher
from pathlib import Path

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------

_BASE_DIR = Path(__file__).resolve().parent          # scripts/fen
_SCRIPTS_DIR = _BASE_DIR.parent                      # scripts
_PROJECT_ROOT = _SCRIPTS_DIR.parent                  # avisa

RUTA_UBIGEO_INEI = _PROJECT_ROOT / "gis" / "ubigeo_inei_2025.csv"
RUTA_UBIGEO_GEODIR = _SCRIPTS_DIR / "geodir-ubigeo-reniec.csv"
RUTA_TOPONIMOS = _SCRIPTS_DIR / "toponimos.json"


# ---------------------------------------------------------------------------
# Text utilities (ported from alcaldes_a_df.py)
# ---------------------------------------------------------------------------

_ESPACIOS_RAROS = re.compile(r"[\u00a0\u1680\u2000-\u200b\u202f\u205f\u3000\ufeff]")


def limpiar(valor) -> str:
    """Normaliza un valor a texto legible: sin espacios raros ni saltos dobles."""
    if valor is None:
        return ""
    texto = str(valor)
    if texto.lower() in {"nan", "none", "nat"}:
        return ""
    texto = unicodedata.normalize("NFKC", texto)
    texto = _ESPACIOS_RAROS.sub(" ", texto)
    texto = re.sub(r"\s+", " ", texto)
    return texto.strip()


def sin_acentos(texto: str) -> str:
    descompuesto = unicodedata.normalize("NFD", texto)
    return "".join(c for c in descompuesto if unicodedata.category(c) != "Mn")


def clave(valor) -> str:
    """Clave agresiva para comparar (mayúsculas, sin acentos ni puntuación)."""
    texto = sin_acentos(limpiar(valor)).upper()
    texto = re.sub(r"[^A-Z0-9 ]+", " ", texto)
    return re.sub(r"\s+", " ", texto).strip()


_PARTICULAS = {"de", "del", "la", "las", "los", "y", "e", "el"}


def normalizar_toponimo(valor) -> str:
    """Deja un topónimo presentable: 'LA MAR' -> 'La Mar', 'Piura' -> 'Piura'."""
    texto = limpiar(valor)
    if not texto:
        return ""
    letras = [c for c in texto if c.isalpha()]
    if letras and all(c.isupper() for c in letras):
        palabras = texto.lower().split()
        texto = " ".join(
            p if (i > 0 and p in _PARTICULAS) else p[:1].upper() + p[1:]
            for i, p in enumerate(palabras)
        )
    return texto.strip(" .,-")


# ---------------------------------------------------------------------------
# Topónimos: correcciones y equivalencias (archivo JSON editable)
# ---------------------------------------------------------------------------


class Toponimos:
    """Correcciones de nombres geográficos y equivalencias para cruzar archivos."""

    def __init__(self, provincias=None, distritos=None, equivalencias=None):
        self.provincias = {clave(k): v for k, v in (provincias or {}).items() if v}
        self.distritos: dict[str, dict[str, str]] = {}
        for provincia, reglas in (distritos or {}).items():
            self.distritos[clave(provincia)] = {
                clave(k): v for k, v in (reglas or {}).items() if v
            }
        self.equivalencias = {
            clave(k): v for k, v in (equivalencias or {}).items() if v
        }

    def __bool__(self) -> bool:
        return bool(self.provincias or self.distritos or self.equivalencias)

    def corregir_provincia(self, valor: str) -> str:
        if not valor:
            return valor
        return self.provincias.get(clave(valor), valor)

    def corregir_distrito(self, valor: str, provincia: str = "") -> str:
        if not valor:
            return valor
        nombre = clave(valor)
        # '*' funciona como regla global para cualquier provincia
        for alcance in (clave(provincia), "*"):
            reglas = self.distritos.get(alcance)
            if reglas and nombre in reglas:
                return reglas[nombre]
        return valor


def cargar_toponimos(ruta=None) -> Toponimos:
    """Lee el JSON de correcciones; si falta, devuelve un mapa vacío."""
    ruta = Path(ruta) if ruta else RUTA_TOPONIMOS
    if not ruta.exists():
        return Toponimos()
    with ruta.open(encoding="utf-8") as archivo:
        datos = json.load(archivo)
    return Toponimos(
        provincias=datos.get("provincias"),
        distritos=datos.get("distritos"),
        equivalencias=datos.get("equivalencias_provincia"),
    )


# ---------------------------------------------------------------------------
# Similitud de nombres propios (ported from alcaldes_a_df.py)
# ---------------------------------------------------------------------------


def _jaro(a: str, b: str) -> float:
    """Similitud de Jaro: coincidencias en ventana, tolera letras fuera de orden."""
    if a == b:
        return 1.0
    la, lb = len(a), len(b)
    if not la or not lb:
        return 0.0

    ventana = max(max(la, lb) // 2 - 1, 0)
    marcado_a = [False] * la
    marcado_b = [False] * lb
    coincidencias = 0
    for i, letra in enumerate(a):
        for j in range(max(0, i - ventana), min(i + ventana + 1, lb)):
            if not marcado_b[j] and b[j] == letra:
                marcado_a[i] = marcado_b[j] = True
                coincidencias += 1
                break
    if not coincidencias:
        return 0.0

    k = 0
    desordenadas = 0
    for i in range(la):
        if marcado_a[i]:
            while not marcado_b[k]:
                k += 1
            if a[i] != b[k]:
                desordenadas += 1
            k += 1
    transposiciones = desordenadas // 2

    return (
        coincidencias / la
        + coincidencias / lb
        + (coincidencias - transposiciones) / coincidencias
    ) / 3


def _jaro_winkler(a: str, b: str) -> float:
    """Jaro con bonus por prefijo común: lo mejor para nombres cortos con erratas."""
    jaro = _jaro(a, b)
    prefijo = 0
    for letra_a, letra_b in zip(a, b):
        if letra_a != letra_b or prefijo == 4:
            break
        prefijo += 1
    if jaro > 0.7:
        jaro += prefijo * 0.1 * (1.0 - jaro)
    return jaro


def _damerau(a: str, b: str) -> int:
    """Distancia de edición con transposiciones (OSA)."""
    la, lb = len(a), len(b)
    d = [[0] * (lb + 1) for _ in range(la + 1)]
    for i in range(la + 1):
        d[i][0] = i
    for j in range(lb + 1):
        d[0][j] = j
    for i in range(1, la + 1):
        for j in range(1, lb + 1):
            coste = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + coste)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + coste)
    return d[la][lb]


def _similitud(a: str, b: str) -> float:
    """Similitud para nombres propios: el máximo de tres vistas complementarias."""
    ca, cb = clave(a), clave(b)
    if not ca or not cb:
        return 0.0
    if ca == cb:
        return 1.0

    jaro_winkler = _jaro_winkler(ca, cb)
    distancia = 1.0 - _damerau(ca, cb) / max(len(ca), len(cb))
    por_palabras = SequenceMatcher(
        None, " ".join(sorted(ca.split())), " ".join(sorted(cb.split()))
    ).ratio()
    return max(jaro_winkler, distancia, por_palabras)


def _mismo_nombre(a: str, b: str) -> bool:
    """Un nombre contenido en el otro: 'JUAN PEREZ' vs 'JUAN PEREZ GOMEZ'."""
    tokens_a, tokens_b = clave(a).split(), clave(b).split()
    if not tokens_a or not tokens_b:
        return False
    corto, largo = (
        (tokens_a, tokens_b) if len(tokens_a) <= len(tokens_b) else (tokens_b, tokens_a)
    )
    if len(corto) < 2:
        return False
    if largo[: len(corto)] == corto:
        return True
    return set(corto).issubset(set(largo))


# ---------------------------------------------------------------------------
# Provincia / distrito: tokens y contención
# ---------------------------------------------------------------------------

_UMBRAL_PROVINCIA = 0.85
_TOKEN_IGNORADO_PROVINCIA = {"DE", "DEL", "LOS", "LAS"}


def _tokens_provincia(texto: str) -> set[str]:
    return {t for t in clave(texto).split() if t not in _TOKEN_IGNORADO_PROVINCIA}


_PARTICULAS_DISTRITO = {"DE", "DEL", "LA", "LAS", "LOS", "Y", "E", "EL"}


def _tokens_distrito(texto) -> set[str]:
    return {t for t in clave(texto).split() if t not in _PARTICULAS_DISTRITO}


def _distrito_contenido(a, b) -> bool:
    """'CORPANQUI' dentro de 'SAN MIGUEL DE CORPANQUI' y 'PAMPAS' en 'PAMPAS GRANDE'."""
    tokens_a, tokens_b = _tokens_distrito(a), _tokens_distrito(b)
    if not tokens_a or not tokens_b:
        return False
    if not (tokens_a <= tokens_b or tokens_b <= tokens_a):
        return False
    return abs(len(tokens_a) - len(tokens_b)) <= 2


# ---------------------------------------------------------------------------
# Parecido ortográfico por n-gramas (ported from alcaldes_a_df.py)
# ---------------------------------------------------------------------------

UMBRAL_PARECIDO = 0.20
MARGEN_PARECIDO = 0.16
_TAMANOS_NGRAMA = (2, 3, 4)
_CACHE_NGRAMAS: dict[str, dict[str, float]] = {}


def _vector_ngramas(texto) -> dict[str, float]:
    """Vector disperso del nombre: n-gramas de caracteres con frecuencia suavizada."""
    c = clave(texto)
    if not c:
        return {}
    if c in _CACHE_NGRAMAS:
        return _CACHE_NGRAMAS[c]
    colchon = f" {c} "
    cuenta: Counter = Counter()
    for tamano in _TAMANOS_NGRAMA:
        for i in range(len(colchon) - tamano + 1):
            cuenta[colchon[i : i + tamano]] += 1
    vector = {grama: 1.0 + math.log(n) for grama, n in cuenta.items()}
    _CACHE_NGRAMAS[c] = vector
    return vector


def _coseno_vectores(a: dict[str, float], b: dict[str, float]) -> float:
    if not a or not b:
        return 0.0
    numerador = sum(a[grama] * b[grama] for grama in set(a) & set(b))
    norma_a = math.sqrt(sum(v * v for v in a.values()))
    norma_b = math.sqrt(sum(v * v for v in b.values()))
    if not norma_a or not norma_b:
        return 0.0
    return numerador / (norma_a * norma_b)


def resolver_por_parecido(
    valor,
    candidatos: list[str],
    umbral: float | None = None,
    margen: float | None = None,
) -> tuple[str, float]:
    """Candidato más parecido en la ortografía, solo si gana con ventaja."""
    umbral = UMBRAL_PARECIDO if umbral is None else umbral
    margen = MARGEN_PARECIDO if margen is None else margen
    vector = _vector_ngramas(valor)
    if not vector or not candidatos:
        return "", 0.0

    pares = sorted(
        ((_coseno_vectores(vector, _vector_ngramas(c)), c) for c in candidatos),
        key=lambda par: -par[0],
    )
    puntaje = pares[0][0]
    if puntaje < umbral:
        return "", puntaje
    if len(pares) > 1 and (puntaje - pares[1][0]) < margen:
        return "", puntaje
    return pares[0][1], puntaje


def _expandir_nombre(
    valor: str, candidatos: list[str], permitir_parecido: bool | None = None
) -> tuple[str, str]:
    """Nombre oficial de `candidatos` que corresponde a `valor`."""
    permitir_parecido = True if permitir_parecido is None else permitir_parecido
    buscado = clave(valor)
    if not buscado:
        return valor, "vacio"
    for candidato in candidatos:
        if clave(candidato) == buscado:
            return candidato, "exacto"
    por_prefijo = [c for c in candidatos if clave(c).startswith(buscado)]
    if len(por_prefijo) == 1:
        return por_prefijo[0], "truncado"
    if len(por_prefijo) > 1:
        if permitir_parecido:
            elegido, _ = resolver_por_parecido(valor, por_prefijo)
            if elegido:
                return elegido, "parecido"
        return valor, "ambiguo"
    if permitir_parecido:
        elegido, _ = resolver_por_parecido(valor, candidatos)
        if elegido:
            return elegido, "parecido"
    return valor, "sin coincidencia"


# ---------------------------------------------------------------------------
# Canonicalization
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class UbigeoRow:
    departamento: str
    provincia: str
    distrito: str
    ubigeo: str


@dataclass
class ResultadoCanonizacion:
    departamento: str
    provincia: str
    distrito: str
    ubigeo: str
    motivo: str
    departamento_motivo: str = ""
    provincia_motivo: str = ""
    distrito_motivo: str = ""
    departamento_rellenado: bool = False
    departamento_corregido: bool = False
    toponimo_provincia: str = ""
    toponimo_distrito: str = ""
    fallback_tipo: str = ""


MOTIVO_DISTRITO_UNICO = "distrito unico (provincia corregida)"
MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS = "distrito unico sin espacios (provincia corregida)"

_RANGO_MOTIVO = {
    "exacto": 0,
    "alias": 1,
    MOTIVO_DISTRITO_UNICO: 1,
    MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS: 1,
    "truncado": 2,
    "nombre contenido": 3,
    "parecido": 4,
    "ambiguo": 5,
    "sin coincidencia": 6,
    "distrito fuera del ubigeo": 6,
    "provincia fuera del ubigeo": 6,
    "sin distrito": 7,
    "sin provincia": 7,
    "vacio": 8,
}

MOTIVOS_RESUELTOS = {
    "exacto",
    "alias",
    MOTIVO_DISTRITO_UNICO,
    MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS,
    "truncado",
    "parecido",
    "nombre contenido",
}


def _combinar_motivos(*motivos: str) -> str:
    return max(motivos, key=lambda m: _RANGO_MOTIVO.get(m, 99))


class ToponymMatcher:
    """Resuelve triples (departamento, provincia, distrito) contra el ubigeo."""

    def __init__(self, ruta_ubigeo=None, ruta_toponimos=None):
        self.toponimos = cargar_toponimos(ruta_toponimos)
        self.ubigeo_rows = self._cargar_ubigeo(ruta_ubigeo)
        self._construir_indices()

    # -- carga ---------------------------------------------------------

    def _cargar_ubigeo(self, ruta=None) -> list[UbigeoRow]:
        if ruta is not None:
            ruta = Path(ruta)
            if not ruta.exists():
                raise FileNotFoundError(ruta)
            return self._corregir_anomalias_ubigeo(self._leer_csv_ubigeo(ruta))
        if RUTA_UBIGEO_INEI.exists():
            return self._corregir_anomalias_ubigeo(self._leer_csv_ubigeo(RUTA_UBIGEO_INEI))
        if RUTA_UBIGEO_GEODIR.exists():
            return self._corregir_anomalias_ubigeo(self._leer_csv_ubigeo(RUTA_UBIGEO_GEODIR))
        raise FileNotFoundError(
            f"No se encontró ubigeo INEI ({RUTA_UBIGEO_INEI}) ni geodir ({RUTA_UBIGEO_GEODIR})"
        )

    @staticmethod
    def _corregir_anomalias_ubigeo(filas: list[UbigeoRow]) -> list[UbigeoRow]:
        """Corrige provincias de un solo distrito con el mismo nombre.

        En ``ubigeo_inei_2025.csv`` la fila ``Cajamarca;Ninabamba;Ninabamba;
        061306`` tiene la provincia mal rotulada: el ubigeo 061306 pertenece al
        rango de Santa Cruz (061301-061311). Si el prefijo de 4 dígitos es
        compartido con otra provincia del mismo departamento, se reasigna el
        distrito a esa provincia. No afecta a provincias legítimas de un solo
        distrito como Purús (250401), cuyo prefijo es único.
        """
        por_provincia: dict[tuple[str, str], list[UbigeoRow]] = {}
        for fila in filas:
            por_provincia.setdefault(
                (clave(fila.departamento), clave(fila.provincia)), []
            ).append(fila)

        duenos_por_prefijo: dict[str, set[tuple[str, str]]] = {}
        for (dep, prov), items in por_provincia.items():
            for fila in items:
                duenos_por_prefijo.setdefault(fila.ubigeo[:4], set()).add((dep, prov))

        corregidas: list[UbigeoRow] = []
        for fila in filas:
            dep = clave(fila.departamento)
            prov = clave(fila.provincia)
            items = por_provincia[(dep, prov)]
            if len(items) == 1 and clave(fila.distrito) == prov:
                duenos = duenos_por_prefijo.get(fila.ubigeo[:4], set()) - {(dep, prov)}
                if len(duenos) == 1:
                    dueno_dep, dueno_prov = next(iter(duenos))
                    nombre_dueno = next(
                        (
                            x.provincia
                            for x in filas
                            if clave(x.departamento) == dueno_dep
                            and clave(x.provincia) == dueno_prov
                        ),
                        fila.provincia,
                    )
                    corregidas.append(
                        UbigeoRow(fila.departamento, nombre_dueno, fila.distrito, fila.ubigeo)
                    )
                    continue
            corregidas.append(fila)
        return corregidas

    @staticmethod
    def _leer_csv_ubigeo(ruta: Path) -> list[UbigeoRow]:
        with ruta.open(encoding="utf-8-sig", newline="") as archivo:
            muestra = archivo.read(4096)
            archivo.seek(0)
            delimitador = ";" if muestra.count(";") > muestra.count(",") else ","
            lector = csv.DictReader(archivo, delimiter=delimitador)
            filas: list[UbigeoRow] = []
            for crudo in lector:
                dep = limpiar(crudo.get("departamento") or crudo.get("Departamento") or "")
                prov = limpiar(crudo.get("provincia") or crudo.get("Provincia") or "")
                dist = limpiar(crudo.get("distrito") or crudo.get("Distrito") or "")
                ubi = limpiar(crudo.get("ubigeo") or crudo.get("Ubigeo") or "")
                if dep and prov and dist and ubi:
                    filas.append(UbigeoRow(dep, prov, dist, ubi))
        return filas

    def _construir_indices(self) -> None:
        self.provincias_base: dict[str, str] = {}
        self.provincia_departamento: dict[str, str] = {}
        self.departamentos_base: dict[str, str] = {}
        self.distritos_por_provincia: dict[str, list[tuple[str, str]]] = {}
        self.ubigeo_por_provincia_distrito: dict[tuple[str, str], str] = {}
        self.provincias_por_distrito_clave: dict[str, set[str]] = {}
        self.distritos_global: dict[str, list[UbigeoRow]] = {}
        self.distritos_global_sin_espacios: dict[str, list[UbigeoRow]] = {}

        for fila in self.ubigeo_rows:
            cp = clave(fila.provincia)
            cd = clave(fila.departamento)
            cdist = clave(fila.distrito)
            self.provincias_base.setdefault(cp, fila.provincia)
            self.provincia_departamento.setdefault(cp, fila.departamento)
            self.departamentos_base.setdefault(cd, fila.departamento)
            self.distritos_por_provincia.setdefault(cp, []).append((fila.distrito, fila.ubigeo))
            self.ubigeo_por_provincia_distrito[(cp, cdist)] = fila.ubigeo
            self.provincias_por_distrito_clave.setdefault(cdist, set()).add(cp)
            self.distritos_global.setdefault(cdist, []).append(fila)
            self.distritos_global_sin_espacios.setdefault(cdist.replace(" ", ""), []).append(fila)

        for cp, items in self.distritos_por_provincia.items():
            vistos: dict[str, tuple[str, str]] = {}
            for nombre, ubi in items:
                vistos.setdefault(clave(nombre), (nombre, ubi))
            self.distritos_por_provincia[cp] = sorted(vistos.values(), key=lambda x: x[0])

    # -- resolución de provincia --------------------------------------

    def _resolver_provincia(self, provincia) -> tuple[str, str, str]:
        texto = normalizar_toponimo(provincia)
        c = clave(texto)
        if not c:
            return "", "vacia", ""
        if c in self.provincias_base:
            return self.provincias_base[c], "exacto", ""

        corregido = self.toponimos.corregir_provincia(texto)
        if corregido and clave(corregido) != c and clave(corregido) in self.provincias_base:
            return self.provincias_base[clave(corregido)], "alias", f"{texto} -> {corregido}"

        alias = self.toponimos.equivalencias.get(c)
        if alias and clave(alias) in self.provincias_base:
            return self.provincias_base[clave(alias)], "alias", f"{texto} -> {alias}"

        tokens = _tokens_provincia(texto)
        por_tokens = [
            nombre
            for nombre in self.provincias_base.values()
            if _tokens_provincia(nombre) == tokens
        ]
        if len(por_tokens) == 1:
            return por_tokens[0], "parecido", ""

        por_inclusion = []
        for nombre in self.provincias_base.values():
            tokens_word = _tokens_provincia(nombre)
            comunes = tokens & tokens_word
            if len(comunes) >= 2 and (tokens <= tokens_word or tokens_word <= tokens):
                por_inclusion.append(nombre)
        if len(por_inclusion) == 1:
            candidato = por_inclusion[0]
            # Si el texto también contiene el nombre completo de otra provincia
            # de un solo token (p. ej. 'SAN MARTIN BELLAVISTA' contiene
            # 'Bellavista'), no se puede decidir cuál es la provincia.
            if len(_tokens_provincia(candidato)) > 1:
                otros = [
                    nombre
                    for nombre in self.provincias_base.values()
                    if len(_tokens_provincia(nombre)) == 1
                    and _tokens_provincia(nombre) <= tokens
                    and clave(nombre) != clave(candidato)
                ]
                if otros:
                    return texto, "ambigua", ""
            return candidato, "parecido", ""
        if len(por_inclusion) > 1:
            return texto, "ambigua", ""

        if not self.provincias_base:
            return texto, "nueva", ""
        puntajes = sorted(
            ((_similitud(texto, nombre), nombre) for nombre in self.provincias_base.values()),
            key=lambda par: par[0],
            reverse=True,
        )
        mejor, nombre_mejor = puntajes[0]
        segundo = puntajes[1][0] if len(puntajes) > 1 else 0.0
        if mejor >= _UMBRAL_PROVINCIA and mejor - segundo >= 0.05:
            return nombre_mejor, "parecido", ""
        return texto, "nueva", ""

    # -- resolución de departamento -----------------------------------

    def _resolver_departamento(self, departamento) -> tuple[str, str]:
        texto = normalizar_toponimo(departamento)
        c = clave(texto)
        if not c:
            return "", "vacia"
        if c in self.departamentos_base:
            return self.departamentos_base[c], "exacto"
        if "CALLAO" in c.split():
            return self.departamentos_base.get("CALLAO", "Callao"), "alias"

        tokens = _tokens_provincia(texto)
        por_tokens = [
            nombre
            for nombre in self.departamentos_base.values()
            if _tokens_provincia(nombre) == tokens
        ]
        if len(por_tokens) == 1:
            return por_tokens[0], "parecido"

        por_inclusion = []
        for nombre in self.departamentos_base.values():
            tokens_word = _tokens_provincia(nombre)
            comunes = tokens & tokens_word
            if len(comunes) >= 2 and (tokens <= tokens_word or tokens_word <= tokens):
                por_inclusion.append(nombre)
        if len(por_inclusion) == 1:
            return por_inclusion[0], "parecido"

        puntajes = sorted(
            ((_similitud(texto, nombre), nombre) for nombre in self.departamentos_base.values()),
            key=lambda par: par[0],
            reverse=True,
        )
        mejor, nombre_mejor = puntajes[0]
        segundo = puntajes[1][0] if len(puntajes) > 1 else 0.0
        if mejor >= _UMBRAL_PROVINCIA and mejor - segundo >= 0.05:
            return nombre_mejor, "parecido"
        return texto, "nueva"

    # -- resolución de distrito ---------------------------------------

    def _distrito_existe_en_otra_provincia(self, distrito_clave: str, provincia_clave: str) -> bool:
        """True si el nombre exacto del distrito pertenece a otra provincia.

        En tablas OCR el nombre puede caer en la provincia equivocada por una
        celda combinada mal extraída. Si el distrito existe tal cual en otra
        provincia, no se fuerza un parecido dentro de la provincia actual.
        """
        provincias = self.provincias_por_distrito_clave.get(distrito_clave)
        if not provincias:
            return False
        return provincia_clave not in provincias

    def _resolver_distrito(self, distrito, provincia_oficial) -> tuple[str, str, str, str]:
        texto = normalizar_toponimo(distrito)
        buscado = clave(texto)
        if not buscado:
            return "", "", "vacio", ""
        provincia_clave = clave(provincia_oficial)
        candidatos = self.distritos_por_provincia.get(provincia_clave, [])
        if not candidatos:
            return texto, "", "sin coincidencia", ""
        nombres = [nombre for nombre, _ in candidatos]

        for nombre, ubi in candidatos:
            if clave(nombre) == buscado:
                return nombre, ubi, "exacto", ""

        corregido = self.toponimos.corregir_distrito(texto, provincia_oficial)
        if corregido and clave(corregido) != buscado:
            for nombre, ubi in candidatos:
                if clave(nombre) == clave(corregido):
                    return nombre, ubi, "alias", f"{texto} -> {corregido}"

        # Contención antes del parecido difuso: evita que un nombre truncado
        # (MAGDALENA -> RIO MAGDALENA) caiga en un falso 'parecido'.
        contenidos = [c for c in nombres if _distrito_contenido(texto, c)]
        if len(contenidos) == 1:
            if self._distrito_existe_en_otra_provincia(buscado, provincia_clave):
                # Permitir si el nombre buscado es sufijo del candidato
                # (p. ej. MAGDALENA -> RIO MAGDALENA), no un prefijo
                # (SANTA CRUZ -> SANTA CRUZ DE CHUCA).
                if not clave(contenidos[0]).endswith(" " + buscado):
                    return texto, "", "distrito fuera del ubigeo", ""
            ubi = self.ubigeo_por_provincia_distrito.get(
                (provincia_clave, clave(contenidos[0])), ""
            )
            return contenidos[0], ubi, "nombre contenido", ""

        oficial, motivo = _expandir_nombre(texto, nombres)
        if motivo in {"exacto", "truncado", "parecido"}:
            if motivo != "exacto" and self._distrito_existe_en_otra_provincia(
                buscado, provincia_clave
            ):
                return texto, "", "distrito fuera del ubigeo", ""
            ubi = self.ubigeo_por_provincia_distrito.get(
                (provincia_clave, clave(oficial)), ""
            )
            return oficial, ubi, motivo, ""

        if motivo == "ambiguo":
            return texto, "", "ambiguo", ""
        return texto, "", "sin coincidencia", ""

    # -- fallback: distrito exacto único ------------------------------

    def _resolver_distrito_unico(
        self, distrito, departamento
    ) -> tuple[str, str, str, str, str]:
        """Resuelve un distrito por su nombre exacto cuando es único.

        Devuelve ``(departamento, provincia, distrito, ubigeo, tipo)`` donde
        ``tipo`` es ``"global"`` (único en todo el ubigeo) o ``"departamento"``
        (único dentro del departamento dado). Si hay varias coincidencias y el
        departamento no desempata, devuelve una tupla vacía: nunca se adivina.
        """
        buscado = clave(distrito)
        if not buscado:
            return "", "", "", "", ""
        candidatos = self.distritos_global.get(buscado, [])
        if not candidatos:
            return "", "", "", "", ""
        if len(candidatos) == 1:
            fila = candidatos[0]
            return fila.departamento, fila.provincia, fila.distrito, fila.ubigeo, "global"

        dep_canon, dep_motivo = self._resolver_departamento(departamento)
        if dep_motivo not in {"exacto", "alias", "parecido"}:
            return "", "", "", "", ""
        dep_clave = clave(dep_canon)
        dentro = [f for f in candidatos if clave(f.departamento) == dep_clave]
        if len(dentro) == 1:
            fila = dentro[0]
            return fila.departamento, fila.provincia, fila.distrito, fila.ubigeo, "departamento"
        return "", "", "", "", ""

    def _resolver_distrito_unico_sin_espacios(
        self, distrito, departamento
    ) -> tuple[str, str, str, str, str]:
        """Igual que `_resolver_distrito_unico`, pero ignorando espacios.

        Corrige variantes OCR como ``ELORO`` -> ``El Oro`` o ``CARMENALTO`` ->
        ``Carmen Alto``. Solo acepta coincidencia exacta tras quitar espacios y
        mantiene las mismas reglas de ambigüedad: si hay varias coincidencias y
        el departamento no desempata, no se resuelve.
        """
        buscado = clave(distrito).replace(" ", "")
        if not buscado:
            return "", "", "", "", ""
        candidatos = self.distritos_global_sin_espacios.get(buscado, [])
        if not candidatos:
            return "", "", "", "", ""
        if len(candidatos) == 1:
            fila = candidatos[0]
            return fila.departamento, fila.provincia, fila.distrito, fila.ubigeo, "global"

        dep_canon, dep_motivo = self._resolver_departamento(departamento)
        if dep_motivo not in {"exacto", "alias", "parecido"}:
            return "", "", "", "", ""
        dep_clave = clave(dep_canon)
        dentro = [f for f in candidatos if clave(f.departamento) == dep_clave]
        if len(dentro) == 1:
            fila = dentro[0]
            return fila.departamento, fila.provincia, fila.distrito, fila.ubigeo, "departamento"
        return "", "", "", "", ""

    # -- API pública ---------------------------------------------------

    def canonicalizar_detalle(
        self, departamento, provincia, distrito
    ) -> ResultadoCanonizacion:
        dep_orig = limpiar(departamento)
        prov_orig = limpiar(provincia)
        dist_orig = limpiar(distrito)

        if not clave(dep_orig) and not clave(prov_orig) and not clave(dist_orig):
            return ResultadoCanonizacion("", "", "", "", "vacio")

        prov_oficial, prov_motivo, toponimo_prov = self._resolver_provincia(prov_orig)
        prov_resuelta = prov_motivo in {"exacto", "alias", "parecido"}

        dep_rellenado = False
        dep_corregido = False
        if prov_resuelta:
            dep_oficial = self.provincia_departamento.get(clave(prov_oficial), "")
            dep_motivo = "provincia"
            if not clave(dep_orig):
                dep_rellenado = True
            elif clave(dep_orig) != clave(dep_oficial):
                dep_corregido = True
        else:
            dep_oficial, dep_motivo = self._resolver_departamento(dep_orig)
            if not dep_oficial:
                dep_oficial = dep_orig

        # Departamento de referencia para el fallback de distrito único: si la
        # provincia se resolvió, su departamento canónico es más fiable que el
        # departamento de entrada (que en OCR también puede estar desalineado).
        dep_para_fallback = dep_oficial if prov_resuelta else dep_orig

        def _resultado_fallback(fb, dist_motivo_previo="", motivo=MOTIVO_DISTRITO_UNICO):
            fb_dep, fb_prov, fb_dist, fb_ubi, fb_tipo = fb
            return ResultadoCanonizacion(
                departamento=fb_dep,
                provincia=fb_prov,
                distrito=fb_dist,
                ubigeo=fb_ubi,
                motivo=motivo,
                departamento_motivo="fallback",
                provincia_motivo=prov_motivo,
                distrito_motivo=dist_motivo_previo or "distrito unico",
                departamento_rellenado=not clave(dep_orig),
                departamento_corregido=bool(clave(dep_orig))
                and clave(dep_orig) != clave(fb_dep),
                toponimo_provincia=toponimo_prov,
                fallback_tipo=fb_tipo,
            )

        if not prov_resuelta:
            fb = self._resolver_distrito_unico(dist_orig, dep_para_fallback)
            if fb[3]:
                return _resultado_fallback(fb)
            fb = self._resolver_distrito_unico_sin_espacios(dist_orig, dep_para_fallback)
            if fb[3]:
                return _resultado_fallback(
                    fb, motivo=MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS
                )
            if not clave(prov_orig):
                motivo = "sin provincia"
            elif prov_motivo == "ambigua":
                motivo = "ambiguo"
            else:
                motivo = "provincia fuera del ubigeo"
            return ResultadoCanonizacion(
                departamento=dep_oficial,
                provincia=prov_orig,
                distrito=dist_orig,
                ubigeo="",
                motivo=motivo,
                departamento_motivo=dep_motivo,
                provincia_motivo=prov_motivo,
                distrito_motivo="",
                departamento_rellenado=dep_rellenado,
                departamento_corregido=dep_corregido,
                toponimo_provincia=toponimo_prov,
            )

        dist_oficial, ubi, dist_motivo, toponimo_dist = self._resolver_distrito(
            dist_orig, prov_oficial
        )
        if not clave(dist_orig):
            dist_salida = dist_orig
            motivo = "sin distrito"
            ubi = ""
        elif dist_motivo in MOTIVOS_RESUELTOS:
            dist_salida = dist_oficial
            motivo = _combinar_motivos(prov_motivo, dist_motivo)
        else:
            fb = self._resolver_distrito_unico(dist_orig, dep_para_fallback)
            if fb[3]:
                return _resultado_fallback(fb, dist_motivo)
            fb = self._resolver_distrito_unico_sin_espacios(dist_orig, dep_para_fallback)
            if fb[3]:
                return _resultado_fallback(
                    fb, dist_motivo, motivo=MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS
                )
            dist_salida = dist_orig
            motivo = _combinar_motivos(prov_motivo, dist_motivo)
            ubi = ""

        return ResultadoCanonizacion(
            departamento=dep_oficial,
            provincia=prov_oficial,
            distrito=dist_salida,
            ubigeo=ubi,
            motivo=motivo,
            departamento_motivo=dep_motivo,
            provincia_motivo=prov_motivo,
            distrito_motivo=dist_motivo,
            departamento_rellenado=dep_rellenado,
            departamento_corregido=dep_corregido,
            toponimo_provincia=toponimo_prov,
            toponimo_distrito=toponimo_dist,
        )

    def canonicalizar(self, departamento, provincia, distrito) -> tuple[str, str, str, str, str]:
        """Devuelve (departamento, provincia, distrito, ubigeo, motivo)."""
        r = self.canonicalizar_detalle(departamento, provincia, distrito)
        return r.departamento, r.provincia, r.distrito, r.ubigeo, r.motivo
