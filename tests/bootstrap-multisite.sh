#!/usr/bin/env bash
# Prepare an isolated multisite stand on port 8492.
set -euo pipefail

dir="$(cd "$(dirname "$0")" && pwd)"
compose=(docker compose -f "$dir/docker-compose.multisite.yml")
wp() {
	"${compose[@]}" exec -T wpcli wp --allow-root "$@"
}

"${compose[@]}" up -d

for _ in $(seq 1 60); do
	if wp core is-installed >/dev/null 2>&1 || wp core version >/dev/null 2>&1; then
		break
	fi
	sleep 2
done

if ! wp core is-installed >/dev/null 2>&1; then
	wp core install \
		--url=http://localhost:8492 \
		--title="Mudrava RUM Multisite" \
		--admin_user=stand \
		--admin_password=stand-local-dev \
		--admin_email=stand@mudrava.local
fi

if ! wp eval 'exit(is_multisite() ? 0 : 1);' >/dev/null 2>&1; then
	wp core multisite-install \
		--url=http://localhost:8492 \
		--base=/ \
		--title="Mudrava RUM Multisite" \
		--admin_user=stand \
		--admin_password=stand-local-dev \
		--admin_email=stand@mudrava.local
fi

if ! wp plugin list --status=active-network --field=name | grep -q '^mudrava-rum$'; then
	wp plugin activate --network mudrava-rum >/dev/null
fi
if ! wp site list --field=url | grep -q 'http://localhost:8492/two/'; then
	wp site create --slug=two --title="Site Two" >/dev/null
fi

wp rewrite structure '/%postname%/' >/dev/null
curl -fsS -o /dev/null http://localhost:8492/
echo "Multisite stand ready at http://localhost:8492"
