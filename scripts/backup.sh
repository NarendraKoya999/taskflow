#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077
ulimit -c 0
if [[ ! -t 0 || $# -lt 2 || $# -gt 3 || ( $1 != save && $1 != check ) || $2 != /*.tfenc ]]; then
  echo "Use bash scripts/backup.sh save|check /absolute/path/file.tfenc [deletion-list-for-check]" >&2
  exit 1
fi
if [[ $1 == save && $# != 2 ]]; then exit 1; fi
unset pass repeat
trap 'unset pass repeat' EXIT
read -rs -p "Backup passphrase (20+ characters) " pass
echo
if [[ $1 == save ]]; then
  read -rs -p "Repeat passphrase " repeat
  echo
  [[ $pass == "$repeat" ]] || exit 1
fi
printf '%s' "$pass" | node scripts/lead-backup.mjs "$@"
