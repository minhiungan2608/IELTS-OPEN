#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v npm >/dev/null 2>&1; then
  echo "Chưa có Node.js. Cài bản LTS tại nodejs.org rồi mở lại file này."
  read -r _
  exit 1
fi
[ -d node_modules ] || npm install || { read -r _; exit 1; }
npm start || read -r _
