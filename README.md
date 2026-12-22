<p align="center">
  <a href="https://mudrava.com/en/projects/mudrava-rum-wordpress-plugin/">
    <img src=".wordpress-org/banner-1544x500.png" alt="Mudrava RUM - Real User Monitoring for WordPress" />
  </a>
</p>

<h1 align="center">Mudrava RUM</h1>

<p align="center">
  Real User Monitoring for WordPress - track actual visitor performance, not synthetic benchmarks.
</p>

<p align="center">
  <a href="https://wordpress.org/plugins/mudrava-rum/"><img src="https://img.shields.io/wordpress/plugin/v/mudrava-rum" alt="WordPress plugin version"></a>
  <a href="https://wordpress.org/plugins/mudrava-rum/"><img src="https://img.shields.io/wordpress/plugin/dt/mudrava-rum" alt="WordPress plugin downloads"></a>
  <a href="https://wordpress.org/plugins/mudrava-rum/"><img src="https://img.shields.io/badge/WordPress-6.2%2B-blue?logo=wordpress" alt="WordPress 6.2+"></a>
  <img src="https://img.shields.io/badge/Tested%20up%20to-WordPress%207.2-21759B?logo=wordpress&logoColor=white" alt="Tested up to WordPress 7.2">
  <a href="https://www.php.net/"><img src="https://img.shields.io/badge/PHP-7.4%2B-777BB4?logo=php&logoColor=white" alt="PHP 7.4+"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPLv2-green" alt="GPL-2.0-or-later"></a>
  <a href="https://mudrava.com/en/"><img src="https://img.shields.io/badge/by-MUDRAVA-021D69" alt="MUDRAVA"></a>
</p>

---

## Why Mudrava RUM?

Synthetic tools like Lighthouse and PageSpeed Insights test from a single location under ideal conditions. **Mudrava RUM** captures what your real visitors actually experience - across devices, networks, and geographies.

| Synthetic Testing | Mudrava RUM |
|---|---|
| Lab environment | Real user data |
| Single location | Global visitors |
| One device profile | Mobile, tablet, desktop |
| Scheduled snapshots | Every pageview (sampled) |
| Theoretical scores | Actual TTFB, LCP, load times |

## Features

- **Real-user metrics** - TTFB, LCP, server generation time, total page load
- **Zero-config collector** - lightweight async JS, no impact on page speed
- **Live Monitor dashboard** - real-time log with sortable columns and filters
- **Performance reports** - on-demand modal with averages, P75 LCP, slowest pages
- **Email summaries** - scheduled daily/weekly via WP-Cron
- **One-click unsubscribe** - every email ends with a signed link, no login needed
- **Critical TTFB alerts** - configurable threshold, consecutive trigger, cooldown
- **Smart sampling** - 100%, 50%, or 10% traffic sampling rate
- **Privacy-first** - no account identifiers, no cookies, no external services, all data stays in your DB
- **Cache-aware** - detects and handles cached page artifacts automatically
- **Extensible** - action/filter hooks for developers

## Screenshots

> Screenshots are available on the [WordPress.org plugin page](https://wordpress.org/plugins/mudrava-rum/).

**Live Monitor** - filterable real-time performance log with color-coded metrics.

**Settings** - sampling rate, retention, excluded roles, email reports, TTFB alerts.

**Report Modal** - aggregated stats, P75 LCP, top slowest pages by LCP.

## Requirements

- WordPress 6.2+
- Tested up to WordPress 7.2
- PHP 7.4+
- WP REST API enabled
- WP-Cron for scheduled emails (or external cron)

## Installation

1. Upload the `mudrava-rum` folder to `/wp-content/plugins/`.
2. Activate via **Plugins → Installed Plugins**.
3. Go to **Mudrava RUM → Settings** to configure sampling, retention, and alerts.
4. Visit **Mudrava RUM → Live Monitor** to see incoming data.

No theme edits required. The frontend collector loads automatically.

## REST API

| Endpoint | Method | Auth | Description |
|---|---|---|---|
| `/wp-json/mudrava-rum/v1/collect` | POST | Nonce | Ingestion endpoint for collector JS |
| `/wp-json/mudrava-rum/v1/logs` | GET | `manage_options` | Paginated log query with filters |
| `/wp-json/mudrava-rum/v1/stats` | GET | `manage_options` | Aggregated statistics |
| `/wp-json/mudrava-rum/v1/send-report` | POST | `manage_options` | Trigger email report |

## Email opt-out

Report recipients stop the emails themselves, from the message, with no login:

| Surface | Method | Auth | Description |
|---|---|---|---|
| `/wp-admin/admin-post.php?action=mdvrm_unsub&t=<token>` | GET or POST | Signed token | Unsubscribes one recipient |
| `/wp-admin/admin-post.php?action=mdvrm_resubscribe&_wpnonce=<nonce>` | GET | `manage_options` | Resume reports from Settings |

How it is held safe:

- The token is `HMAC-SHA256( 'mdvrm_unsub|' + address, site secret )` truncated to 40 hex characters, 160 bits. It is derived, not stored, so there is no token table and nothing to expire.
- The secret is generated once into a non-autoloaded option and is independent of core salts, so links already sitting in inboxes keep working after a salt rotation.
- The address never appears in the URL. A token is matched against a short closed candidate list (configured recipient, admin email, previously opted-out addresses) with `hash_equals()`.
- An opt-out is stored as `address => timestamp` in the `mdvrm_optouts` option with an optional configurable size limit, and it stops both scheduled reports and TTFB alerts for that address only. Other recipients keep receiving emails.
- Every message carries `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058), so a compliant mail client offers its own unsubscribe button that posts for you.
- Requests that look like link previews or scanners (`X-Purpose: preview`, `X-Moz: prefetch`, `Sec-Purpose: prefetch`) answer without changing any state. Method overrides are rejected, forged tokens are rate limited per peer address, the response page is `no-store` and `noindex`, and it never echoes an address back.
- Settings shows an "Emails are paused" notice with a Resume reports button whenever the configured recipient has unsubscribed.

## Hooks for Developers

```php
// Filter whether to track a request
add_filter( 'mdvrm_should_track_request', function ( $track, $settings ) {
    return $track;
}, 10, 2 );

// Choose the P75 percentile method. Use legacy-floor only for temporary compatibility.
add_filter( 'mdvrm_p75_percentile_method', function () {
    return 'legacy-floor';
} );

// Modify log data before insertion
add_filter( 'mdvrm_before_insert', function ( $row ) {
    return $row;
} );

// React after an event has been stored
add_action( 'mdvrm_log_inserted', function ( $insert_id, $row ) {
    // ...
}, 10, 2 );

// Filter collector settings for frontend JS
add_filter( 'mdvrm_collector_settings', function ( $localize ) {
    return $localize;
} );

// Customize email report subject/content
add_filter( 'mdvrm_report_email_subject', function ( $subject, $recipient, $site_name, $stats ) {
    return $subject;
}, 10, 4 );

add_filter( 'mdvrm_report_email_body', function ( $body, $recipient, $stats ) {
    return $body;
}, 10, 3 );

add_filter( 'mdvrm_alert_email_subject', function ( $subject ) {
    return $subject;
} );

// Change the unsubscribe line appended to every email
add_filter( 'mdvrm_email_unsubscribe_line', function ( $footer, $link, $recipient ) {
    return $footer;
}, 10, 3 );

// Opt out storage is unlimited by default. Use a positive value to enable eviction.
add_filter( 'mdvrm_optout_max', function () {
    return 50;
} );

// A recipient stopped the emails
add_action( 'mdvrm_unsubscribed', function ( $email ) {
    // ...
} );

// A recipient was re-subscribed from the settings page
add_action( 'mdvrm_resubscribed', function ( $email ) {
    // ...
} );

// Action after plugin is fully loaded
add_action( 'mdvrm_loaded', function ( $plugin ) {
    // ...
} );
```

## Data Collected

| Field | Description |
|---|---|
| `event_time` | UTC timestamp |
| `url` | Page URL |
| `server_time` | PHP generation time (seconds) |
| `ttfb` | Time to First Byte (seconds) |
| `lcp` | Largest Contentful Paint (seconds) |
| `total_load` | Full page load time (seconds) |
| `memory_peak` | PHP peak memory (bytes) |
| `device` | `mobile` / `tablet` / `desktop` |
| `net` | `4g` / `3g` / `2g` / `slow-2g` |
| `country` | ISO code from CF-IPCountry only for a trusted Cloudflare proxy |
| `user_role` | Non-unique role label for tracked logged-in visitors |
| `session_id` | Random ID (sessionStorage, not a cookie) |

**No account identifiers are collected from visitors.** Emails, usernames, and identity profile data are not stored in the metrics table. No cookies are set. No data leaves your server.

The only address the plugin can ever store is a report recipient that used its unsubscribe link. That entry lives in the `mdvrm_optouts` option as `address => timestamp`, it is not joined to any visitor record, and deleting the plugin removes it.

## Development

```bash
# Install dev dependencies
composer install

# Run PHPCS linting
composer lint

# Auto-fix coding standard issues
composer lint:fix

# Install JavaScript dependencies
npm ci

# Build minified assets
npm run build:assets

# Verify minified assets are synchronized
npm run check:assets

# Run JavaScript tests
npm run test:js

# Refresh the translation template
php tools/make-pot.php
```

### Integration stand (Docker)

`tests/docker-compose.stand.yml` starts MySQL, WordPress on PHP 8.3, WP-CLI, and Mailpit. It mounts
`plugin/` directly into `wp-content/plugins/mudrava-rum`, so edits on the host are live inside the site.

```bash
bash tests/bootstrap-stand.sh   # core install, plugin activation, Plugin Check, demo data
bash tests/run.sh               # 21 integration suites run against the live stand
```

- Site: `http://localhost:8490`, admin `stand` / `stand-local-dev`, bound to 127.0.0.1 only
- Mailpit: `http://localhost:8491`. It is the stand's `wp_mail` transport, so a real message arrives
  with its `List-Unsubscribe` headers and its unsubscribe link can be opened in a browser
- One real report, with the link printed:
  `docker compose -f tests/docker-compose.stand.yml exec -T wp wp --allow-root eval-file /var/www/dev/tests/stand-mail-check.php`

### Multisite stand

`bash tests/run-multisite.sh` prepares an isolated two-blog multisite on `http://localhost:8492`, verifies per-blog table isolation and uninstall cleanup, and restores network activation afterward.

### WordPress.org Plugin Check

Plugin Check runs inside the stand and must report nothing before a release:

```bash
docker compose -f tests/docker-compose.stand.yml exec -T wpcli wp --allow-root plugin check mudrava-rum
docker compose -f tests/docker-compose.stand.yml down              # keeps the data
docker compose -f tests/docker-compose.stand.yml down -v           # also drops it
```

## Contributing

Contributions are welcome. Please open an issue first to discuss proposed changes.

1. Fork the repository
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

Before you start, read the [contributing checklist](.github/pull_request_template.md),
the [security policy](SECURITY.md), the [Code of Conduct](CODE_OF_CONDUCT.md),
the [accessibility statement](ACCESSIBILITY.md) and [support options](SUPPORT.md).

## License

GPL-2.0-or-later - see [LICENSE](LICENSE) for details.

## Credits

Built by [MUDRAVA](https://mudrava.com/en/) - a digital product studio specializing in WordPress, web performance, and design systems.

- [mudrava.com](https://mudrava.com/en/)
- [support@mudrava.com](mailto:support@mudrava.com)
