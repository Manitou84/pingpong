#!/bin/sh
# Pubblica la copia di sviluppo dentro una versione: sh pubblica.sh 15
# Scrive l'impronta (COPIA in app.js + copia.txt) così le app già aperte si accorgono dell'aggiornamento.
set -e
cd "$(dirname "$0")"; V="$1"; [ -d "v/$V" ] || { echo "manca v/$V"; exit 1; }
sed -i 's/^const COPIA = "[^"]*"/const COPIA = "0"/' app.js
C=$(cat app.js style.css avatars.js index.html config.js | sha256sum | cut -c1-12)
sed -i "s/^const COPIA = \"0\"/const COPIA = \"$C\"/" app.js
N=$(sed -n 's/.*"pingpong-v\([0-9]*\)".*/\1/p' sw.js | head -1); sed -i "s/\"pingpong-v$N\"/\"pingpong-v$((N+1))\"/" sw.js
echo "$C" > copia.txt
cp app.js style.css avatars.js sw.js copia.txt "v/$V/"
echo "copia $C, cache $((N+1)), versione $V"
