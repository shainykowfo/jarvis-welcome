#!/bin/bash
# Install from the disk image as a user would, start the app, ask the listener how it is and play the scene.
set -euo pipefail
mkdir -p smoke; hdiutil attach dist/*.dmg -mountpoint /tmp/dmg -nobrowse -quiet
cp -R "/tmp/dmg/Jarvis Welcome.app" /Applications/; hdiutil detach /tmp/dmg -quiet
APP="/Applications/Jarvis Welcome.app"; RUN="$HOME/Library/Application Support/Jarvis Welcome/runtime"
codesign --verify --deep --strict "$APP"; plutil -p "$APP/Contents/Info.plist" | grep -E "Microphone|UIElement"
trap 'cp "$RUN/jarvis.log" "$RUN/session/stats.json" smoke/ 2>/dev/null || true; cat "$RUN/jarvis.log" || true' EXIT
open "$APP" --args --smoke
for i in $(seq 40); do [ -f "$RUN/control.json" ] && break; sleep 1; done
PORT=$(plutil -extract port raw "$RUN/control.json"); TOKEN=$(plutil -extract token raw "$RUN/control.json")
ask() { curl -sf -m 15 -H "X-Token: $TOKEN" "$@"; echo; }
ask "http://127.0.0.1:$PORT/state"; sleep 6; screencapture -x smoke/window.png
ask -d '{"do":"cities","q":"Nuremberg"}' "http://127.0.0.1:$PORT/cmd"
ask -d '{"do":"set","key":"autostart","value":true}' "http://127.0.0.1:$PORT/cmd"; plutil -lint ~/Library/LaunchAgents/io.github.shainykowfo.jarvis-welcome.plist
ask -d '{"do":"play"}' "http://127.0.0.1:$PORT/cmd"
for i in 1 2 3 4 5 6; do sleep 4; screencapture -x "smoke/scene-$i.png"; cat "$RUN/session/scene.json" || true; echo; done
pkill -TERM -f "MacOS/Jarvis Welcome --smoke"       # the app itself, not the scene, which has the same name
sleep 4; ! pgrep -fl "listener/listener" || { echo "the listener stayed after quitting"; exit 1; }
# A virtual Intel Mac has no graphics card: there the scene only says what it drew with.
if [ ! -f smoke/stats.json ] && [ ! -f "$RUN/session/stats.json" ]; then
  system_profiler SPDisplaysDataType | grep -iE "chipset|metal|vendor" || echo "no graphics card"
  mkdir -p /tmp/look/s; cp "$RUN/session/session.json" /tmp/look/s/ 2>/dev/null || true; echo '{"go":1}' > /tmp/look/s/go.json
  "$APP/Contents/MacOS/Jarvis Welcome" --session=/tmp/look/s --shots="$PWD/smoke" --solo --sec=3,9 --enable-logging=stderr 2>&1 & P=$!
  sleep 50; kill $P 2>/dev/null || true
  [ "$(uname -m)" = x86_64 ]
fi
