#!/bin/sh
# PROTOTYPE. Run: sh prototype/serve.sh   then open the printed address on a phone on the same Wi-Fi.
cd "$(dirname "$0")" && echo "http://$(ipconfig getifaddr en0):8765/" && exec python3 -m http.server 8765
