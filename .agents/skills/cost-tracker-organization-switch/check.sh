#!/usr/bin/env bash
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../../.."
cache="${XDG_CACHE_HOME:-$HOME/.cache}/greendex/organization-switch"
java=${JAVA:-java}
if [[ -z ${JAVA:-} && -x "$cache/jre-21/bin/java" ]]; then
  java="$cache/jre-21/bin/java"
fi
command -v "$java" >/dev/null || { echo "Install Java 11+ or set JAVA to its executable." >&2; exit 2; }

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
jar="$cache/tla2tools-1.7.4.jar"
checksum=936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88
if [[ ! -f "$jar" ]]; then
  mkdir -p "$cache"
  curl -fsSL --max-time 90 'https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar' -o "$work/download.jar"
  echo "$checksum  $work/download.jar" | sha256sum --check
  mv "$work/download.jar" "$jar"
fi
echo "$checksum  $jar" | sha256sum --check
cp "$here"/OrganizationSwitch.{cfg,tla} "$work/"
(
  cd "$work"
  "$java" -XX:+UseParallelGC -cp "$jar" tlc2.TLC -workers 1 OrganizationSwitch
)

files=(src/features/organizations/components/spa/organization-{switcher,settings}.unit.test.tsx)
for file in "${files[@]}"; do
  [[ -f "apps/cost-tracker/$file" ]] || { echo "Missing test: $file" >&2; exit 2; }
done
pnpm --dir apps/cost-tracker exec vitest run "${files[@]}" --maxWorkers=2
