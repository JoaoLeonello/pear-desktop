#!/usr/bin/env bash
set -euo pipefail

dir="$(cd "$(dirname "$0")" && pwd)"
share="$HOME/.local/share/ytm-setup"
conf="$HOME/.config/YouTube Music/config.json"

url=$(curl -fsSL https://api.github.com/repos/JoaoLeonello/pear-desktop/releases/tags/jao-latest | grep -oE 'https://[^"]+_amd64\.deb' | head -1)
tmp=$(mktemp -d)
curl -fsSL -o "$tmp/pear.deb" "$url"
sudo apt install -y --allow-downgrades "$tmp/pear.deb"

mkdir -p "$share" "$(dirname "$conf")" "$HOME/.local/share/applications"
cp "$dir/vidro.css" "$dir/icon.png" "$share/"

python3 - "$conf" "$share/vidro.css" <<'PY'
import json, os, sys
path, theme = sys.argv[1], sys.argv[2]
cfg = json.load(open(path)) if os.path.exists(path) else {}
cfg.setdefault("options", {})["themes"] = [theme]
for name in ("album-color-theme", "picture-in-picture", "synced-lyrics", "cover-flow"):
    cfg.setdefault("plugins", {}).setdefault(name, {})["enabled"] = True
for name in ("navigation", "ambient-mode", "transparent-player"):
    cfg["plugins"].setdefault(name, {})["enabled"] = False
cfg["options"]["autoUpdates"] = False
json.dump(cfg, open(path, "w"), indent="\t")
PY

src="${YTM_DESKTOP:-/usr/share/applications/com.github.th-ch.youtube-music.desktop}"
if [ -f "$src" ]; then
  sed "s|^Icon=.*|Icon=$share/icon.png|" "$src" > "$HOME/.local/share/applications/$(basename "$src")"
fi
update-desktop-database "$HOME/.local/share/applications" 2>/dev/null || true

echo "Pronto. Feche o YouTube Music se estiver aberto e abra de novo."
