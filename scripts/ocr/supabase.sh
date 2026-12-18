#!/usr/bin/env bash
set -euo pipefail

# ─── Configuración (puedes exportarlas antes de correr el script) ───
SUPABASE_URL="https://hdfxkgcmfytqayoienul.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="sb_secret_yKXGeEb4BdBtX1V3vl6PnQ_UkkCwXGj"

BUCKET="${SUPABASE_BUCKET:-renders-batch}"
RENDERS_DIR="${RENDERS_DIR:-renders}"
IS_PUBLIC="${SUPABASE_PUBLIC_BUCKET:-false}"   # true = público | false = privado + signed URLs
EXPIRES_IN="${SIGNED_URL_EXPIRES_IN:-172800}"  # 48h en segundos (172800)
OUT_JSON="${OUT_JSON:-renders_urls.json}"

# Quitar barra final si la tiene
SUPABASE_URL="${SUPABASE_URL%/}"

echo "=== 1) Creando bucket '${BUCKET}' (public=${IS_PUBLIC}) ==="
HTTP_CODE=$(curl -sS -o /tmp/sb_bucket.json -w "%{http_code}" \
  -X POST "${SUPABASE_URL}/storage/v1/bucket" \
  -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Content-Type: application/json" \
  -d "{\"id\":\"${BUCKET}\",\"name\":\"${BUCKET}\",\"public\":${IS_PUBLIC}}")

if [[ "${HTTP_CODE}" == "200" || "${HTTP_CODE}" == "201" ]]; then
  echo "Bucket creado correctamente."
elif [[ "${HTTP_CODE}" == "400" || "${HTTP_CODE}" == "409" ]]; then
  echo "El bucket ya existe (HTTP ${HTTP_CODE}), continuando..."
else
  echo "Error creando bucket (HTTP ${HTTP_CODE}):"
  cat /tmp/sb_bucket.json
  exit 1
fi

echo "=== 2) Subiendo PNGs desde '${RENDERS_DIR}' ==="
shopt -s nullglob
FILES=("${RENDERS_DIR}"/*.png)
if [[ ${#FILES[@]} -eq 0 ]]; then
  echo "No se encontraron archivos .png en '${RENDERS_DIR}'."
  exit 1
fi

TMP_MAP=$(mktemp)
trap 'rm -f "${TMP_MAP}" /tmp/sb_bucket.json /tmp/sb_sign.json /tmp/sb_up.json' EXIT

COUNT=0
TOTAL=${#FILES[@]}

for filepath in "${FILES[@]}"; do
  filename=$(basename "${filepath}")
  COUNT=$((COUNT + 1))

  UP_CODE=$(curl -sS -o /tmp/sb_up.json -w "%{http_code}" \
    -X POST "${SUPABASE_URL}/storage/v1/object/${BUCKET}/${filename}" \
    -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
    -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" \
    -H "Content-Type: image/png" \
    -H "x-upsert: true" \
    --data-binary "@${filepath}")

  if [[ "${UP_CODE}" != "200" && "${UP_CODE}" != "201" ]]; then
    echo "[${COUNT}/${TOTAL}] ERROR subiendo ${filename} (HTTP ${UP_CODE}):"
    cat /tmp/sb_up.json
    exit 1
  fi

  if [[ "${IS_PUBLIC}" == "true" ]]; then
    FILE_URL="${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${filename}"
  else
    SIGN_CODE=$(curl -sS -o /tmp/sb_sign.json -w "%{http_code}" \
      -X POST "${SUPABASE_URL}/storage/v1/object/sign/${BUCKET}/${filename}" \
      -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
      -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" \
      -H "Content-Type: application/json" \
      -d "{\"expiresIn\":${EXPIRES_IN}}")

    if [[ "${SIGN_CODE}" != "200" && "${SIGN_CODE}" != "201" ]]; then
      echo "[${COUNT}/${TOTAL}] ERROR firmando ${filename} (HTTP ${SIGN_CODE}):"
      cat /tmp/sb_sign.json
      exit 1
    fi

    # Extrae signedURL usando python3 (viene instalado en casi todo entorno)
    SIGNED_PATH=$(python3 -c 'import json,sys; print(json.load(open("/tmp/sb_sign.json"))["signedURL"])')
    FILE_URL="${SUPABASE_URL}/storage/v1${SIGNED_PATH}"
  fi

  printf '%s\t%s\n' "${filename}" "${FILE_URL}" >> "${TMP_MAP}"
  echo "[${COUNT}/${TOTAL}] OK -> ${filename}"
done

echo "=== 3) Generando '${OUT_JSON}' ==="
python3 - "${TMP_MAP}" "${OUT_JSON}" <<'PY'
import json, sys
tmp_map, out_json = sys.argv[1], sys.argv[2]
mapping = {}
with open(tmp_map, "r", encoding="utf-8") as f:
    for line in f:
        name, url = line.rstrip("\n").split("\t", 1)
        mapping[name] = url
with open(out_json, "w", encoding="utf-8") as f:
    json.dump(mapping, f, indent=2, ensure_ascii=False)
print(f"Guardado {out_json} con {len(mapping)} URLs.")
PY
