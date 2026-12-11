#!/usr/bin/env bash
# Vérifie que chaque lien externe publié répond (200/3xx). Les sites officiels filtrent parfois les robots : un 403 est signalé à part.
cd "$(dirname "$0")/../public"
fail=0
for u in $(grep -ohE 'href="https?://[^"]+"' *.html | sed 's/href="//;s/"$//' | sort -u | grep -v 'paie-juste.pages.dev'); do
  code=$(curl -s -o /dev/null -L -A "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36" -w "%{http_code}" --max-time 25 "$u")
  case "$code" in 200|301|302|308) echo "OK   $code $u";; 403|429) echo "WARN $code $u (filtre anti-robot)";; *) echo "FAIL $code $u"; fail=1;; esac
done
exit $fail
