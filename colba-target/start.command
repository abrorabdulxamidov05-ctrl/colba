#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo "Node.js topilmadi. https://nodejs.org dan LTS versiyani o'rnating."; open https://nodejs.org; read -p "Enter..."; exit 1; fi
[ -d node_modules ] || { echo "Kutubxonalar o'rnatilmoqda..."; npm install --omit=dev; }
node --no-warnings scripts/local.js
