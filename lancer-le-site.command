#!/bin/bash
# Double-clique sur ce fichier pour lancer le site en local.
cd "$(dirname "$0")"
PORT=8000
while lsof -i :$PORT >/dev/null 2>&1; do PORT=$((PORT+1)); done
echo "Site lancé sur http://localhost:$PORT  (ferme cette fenêtre pour l'arrêter)"
( sleep 1; open "http://localhost:$PORT" ) &
python3 -m http.server $PORT
