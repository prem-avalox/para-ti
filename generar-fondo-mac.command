#!/bin/bash
set -euo pipefail

# Generador de fondo de pantalla dinámico (.heic) para MacBook Air M1 (2560x1600)
# Captura los 5 momentos del ciclo día-noche del lirio 3D sin UI y los empaqueta
# con metadatos nativos apple_desktop:h24 de macOS.

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
OUT_DIR="$PROJECT_DIR/wallpaper"
OUT_HEIC="$OUT_DIR/Lirio-Dinamico-MacBook.heic"
PACK_SRC="$PROJECT_DIR/scripts/pack_dynamic_heic.m"
CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

if [ ! -x "$CHROME_BIN" ]; then
  echo "Error: No se encontró Google Chrome en $CHROME_BIN" >&2
  exit 1
fi

if ! command -v clang >/dev/null 2>&1; then
  echo "Error: Se requiere clang (Xcode Command Line Tools) para empaquetar HEIC." >&2
  exit 1
fi

KEEP_FRAMES_DIR="${1:-}"
if [ -n "$KEEP_FRAMES_DIR" ]; then
  mkdir -p "$KEEP_FRAMES_DIR"
  WORK_DIR="$KEEP_FRAMES_DIR"
  CLEAN_WORK=0
else
  WORK_DIR="$(mktemp -d)"
  CLEAN_WORK=1
fi

SRV_PID=""
cleanup() {
  if [ -n "$SRV_PID" ]; then
    kill "$SRV_PID" 2>/dev/null || true
  fi
  if [ "$CLEAN_WORK" -eq 1 ] && [ -d "$WORK_DIR" ]; then
    rm -rf "$WORK_DIR"
  fi
}
trap cleanup EXIT

PORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()')"

echo "Iniciando servidor local temporal en puerto $PORT..."
python3 -m http.server "$PORT" --directory "$PROJECT_DIR" >/dev/null 2>&1 &
SRV_PID=$!

# Esperar a que responda el servidor local
for _ in $(seq 1 20); do
  if python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:$PORT/index.html', timeout=1)" >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done

echo "Compilando empaquetador nativo macOS HEIC..."
PACK_BIN="$WORK_DIR/pack_dynamic_heic"
clang -O2 -fobjc-arc \
  -framework Foundation \
  -framework CoreGraphics \
  -framework ImageIO \
  -framework UniformTypeIdentifiers \
  "$PACK_SRC" -o "$PACK_BIN"

TIMES=(noche amanecer mediodia atardecer anochecer)
FRAME_FILES=()

for t in "${TIMES[@]}"; do
  FRAME_PATH="$WORK_DIR/$t.png"
  echo "Capturando escena 3D ($t) a 2560x1600..."
  "$CHROME_BIN" \
    --headless=new \
    --disable-gpu-sandbox \
    --enable-webgl \
    --ignore-gpu-blocklist \
    --window-size=2560,1600 \
    --force-device-scale-factor=1 \
    --hide-scrollbars \
    --virtual-time-budget=5000 \
    --screenshot="$FRAME_PATH" \
    "http://127.0.0.1:$PORT/index.html#wallpaper?time=$t" >/dev/null 2>&1
  FRAME_FILES+=("$FRAME_PATH")
done

mkdir -p "$OUT_DIR"
"$PACK_BIN" "$OUT_HEIC" "${FRAME_FILES[@]}"

echo ""
echo "¡Listo! Fondo dinámico generado en:"
echo "  $OUT_HEIC"
echo ""
echo "Cómo usarlo en la MacBook Air M1:"
echo "  1. Haz clic derecho sobre Lirio-Dinamico-MacBook.heic -> Establecer imagen de escritorio"
echo "     (o en Ajustes del Sistema -> Fondo de pantalla -> Añadir foto / carpeta)."
echo "  2. Selecciona modo 'Dinámico' para que cambie solo según la hora del día."
