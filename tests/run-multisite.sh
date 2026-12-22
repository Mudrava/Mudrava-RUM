#!/usr/bin/env bash
# Run multisite uninstall and activation verification.
set -euo pipefail

dir="$(cd "$(dirname "$0")" && pwd)"
bash "$dir/bootstrap-multisite.sh"
compose=(docker compose -f "$dir/docker-compose.multisite.yml")

set +e
"${compose[@]}" exec -T wpcli wp --allow-root eval-file /var/www/dev/tests/multisite-uninstall.php
status=$?
set -e

"${compose[@]}" exec -T wpcli wp --allow-root plugin deactivate --network mudrava-rum >/dev/null
"${compose[@]}" exec -T wpcli wp --allow-root plugin activate --network mudrava-rum >/dev/null

exit "$status"
