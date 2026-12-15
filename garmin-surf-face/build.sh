#!/usr/bin/env bash
# Build the face (or the probe) with the Connect IQ SDK, on a Mac or in GitHub
# Actions (.github/workflows/garmin-face.yml sets SDK and GARMIN_KEY).
#   ./build.sh                 face for the 50 mm watch   -> bin/SurfFace.prg
#   ./build.sh sim             same, then run it in the simulator
#   ./build.sh probe           the probe                  -> bin/SurfProbe.prg
#   ./build.sh probe sim       the probe in the simulator
#   ./build.sh 45              face for the 45 mm watch   -> bin/SurfFace-45mm.prg
#   ./build.sh store           bin/SurfFace.iq for a Connect IQ store beta upload
# The developer key defaults to ~/.garmin/developer_key.der (set GARMIN_KEY to change).
set -euo pipefail
cd "$(dirname "$0")"

PROJECT=face; SIZE=50; ACTION=build
for arg in "$@"; do
  case "$arg" in
    face|probe) PROJECT="$arg" ;;
    45|50) SIZE="$arg" ;;
    sim|store) ACTION="$arg" ;;
    *) echo "Unknown option: $arg (use face, probe, 45, 50, sim or store)"; exit 1 ;;
  esac
done
DEVICE="instinct3amoled${SIZE}mm"
if [ "$PROJECT" = face ]; then NAME=SurfFace; else NAME=SurfProbe; fi
OUT="$NAME"; [ "$SIZE" = 45 ] && OUT="$NAME-45mm"
KEY="${GARMIN_KEY:-$HOME/.garmin/developer_key.der}"
CIQ="$HOME/Library/Application Support/Garmin/ConnectIQ"

if [ -z "${SDK:-}" ]; then
  if [ -f "$CIQ/current-sdk.cfg" ]; then
    SDK="$(tr -d '\r\n' < "$CIQ/current-sdk.cfg")"
  else
    SDK="$(ls -d "$CIQ"/Sdks/connectiq-sdk-* 2>/dev/null | sort | tail -1 || true)"
  fi
fi
SDK="${SDK%/}"
if [ -z "$SDK" ] || [ ! -x "$SDK/bin/monkeyc" ]; then
  echo "Connect IQ SDK not found. Install it with the SDK Manager (docs/04-mac-setup.md, step 2)."; exit 1
fi
if [ ! -f "$KEY" ]; then
  echo "No developer key at $KEY (docs/04-mac-setup.md, step 3)."; exit 1
fi
mkdir -p bin

if [ "$ACTION" = store ]; then
  "$SDK/bin/monkeyc" -e -r -f "$PROJECT/monkey.jungle" -o "bin/$NAME.iq" -y "$KEY"
  echo "Packaged bin/$NAME.iq for a beta upload to the Connect IQ store."
  exit 0
fi

"$SDK/bin/monkeyc" -d "$DEVICE" -f "$PROJECT/monkey.jungle" -o "bin/$OUT.prg" -y "$KEY" -w
echo "Built bin/$OUT.prg for $DEVICE."

if [ "$ACTION" = sim ]; then
  if ! pgrep -f "ConnectIQ|simulator" >/dev/null 2>&1; then
    "$SDK/bin/connectiq" >/dev/null 2>&1 &
    sleep 5
  fi
  "$SDK/bin/monkeydo" "bin/$OUT.prg" "$DEVICE"
fi
