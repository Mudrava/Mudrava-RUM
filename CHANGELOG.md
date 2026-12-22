# Changelog

All notable changes to Mudrava RUM will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.2.0], 22 December 2026

### Added

1. Multisite table isolation and network activation cleanup.
2. Configurable opt out storage limits and Fetch Metadata preview protection.
3. Accessible admin controls and synchronized minified assets.

### Changed

1. P75 LCP uses nearest-rank by default. The legacy-floor method remains available through `mdvrm_p75_percentile_method`.
2. Cloudflare country headers require Cloudflare trust and a trusted direct peer.
3. Opt out storage is unlimited by default. Set `mdvrm_optout_max` to a positive value to enable eviction.

### Fixed

1. Aggregate cache invalidation, large trend aggregation, FIFO retention, alert delivery failures, collector timing and delivery, CSV export, and REST input validation.

### Verified

1. 21 integration suites on WordPress 7.2 with PHP 8.3.
2. Two-blog multisite uninstall and network activation.
3. 16 JavaScript tests, asset synchronization, PHPCS, Composer audit, Plugin Check, and real browser flows.

## [1.1.1] - 2026-12-10

### Changed

- Tested up to WordPress 7.2. The five integration suites pass on a live WordPress 7.2 with a clean debug log. No functional changes.

## [1.1.0] - 2026-11-27

### Added

- Unsubscribe link in every email. Reports and critical TTFB alerts now end with a signed
  one-click link, and every message carries `List-Unsubscribe` plus
  `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058), so a recipient can stop the
  emails from the message itself, in the browser or with the mail client's own Unsubscribe button,
  without ever reaching the admin area.
- `MDVRM_Unsubscribe`: token derivation and verification, opt-out storage, the public endpoint on
  `admin-post.php`, the response page, and the administrator resume action.
- Settings shows an "Emails are paused" notice with a Resume reports button whenever the
  configured recipient has unsubscribed, and the manual "Send test now" action answers with that
  reason instead of a generic mail failure.
- Developer hooks: `mdvrm_unsubscribed`, `mdvrm_resubscribed`, `mdvrm_email_unsubscribe_line`.
- Integration suite `tests/05-unsubscribe.php` (67 assertions) covering token shape, forged and
  malformed tokens, preview requests, idempotent clicks, silenced reports and alerts, resume,
  recipient isolation, throttling, storage caps, malformed stored data, and uninstall coverage.
- Reproducible Docker stand: `tests/docker-compose.stand.yml` (MySQL, WordPress on PHP 8.3,
  WP-CLI, Mailpit) plus `tests/bootstrap-stand.sh`. The plugin directory is mounted straight into
  the site, and `tests/stand-mail-check.php` sends one real report and prints its unsubscribe link.

### Security

- The unsubscribe token is `HMAC-SHA256( 'mdvrm_unsub|' + address, site secret )` truncated to 40
  hex characters, 160 bits. It is derived rather than stored, so no token table exists and nothing
  has to expire. Tokens are compared with `hash_equals()` against a closed candidate set, and the
  recipient address is never present in the link.
- The signing secret is generated once into a non-autoloaded option and is independent of
  `wp_salt()`, so links already in inboxes survive a salts rotation and the key stays out of the
  options loaded on every request.
- Requests that look like link previews or scanners (`X-Purpose: preview`, `X-Moz: prefetch`,
  `Sec-Purpose: prefetch`) are answered without changing any state. HTTP method overrides are
  rejected, forged tokens are counted per peer address and throttled, malformed requests return
  400, and the response page is `no-store` and `noindex` and never echoes an address back.
- Opt-out storage is bounded, validated on read, and rebuilt on write, so a corrupted option cannot
  silently unsubscribe someone. Both new options are removed on uninstall.

### Fixed

- The `Tested up to` header now states the major version (`7.1`), which Plugin Check requires; the
  previous `7.1.4` was reported as an error.
- `tests/run.sh` reported SUITE PASS whenever the WP-CLI process exited cleanly. Assertion failures
  printed `FAIL` and were still swallowed, so a broken suite looked green. The runner now counts
  `FAIL`, `MAILFAIL`, fatal and parse errors and fails the run on any of them.
- Scheduled reports no longer rebuild the full aggregate every hour for a recipient that is not
  receiving emails; the opt-out check runs before the stats query.
- TTFB alert bookkeeping no longer records an alert as sent when the recipient has opted out.

### Verified

- WordPress 7.1.5 with PHP 8.3 on the new Docker stand: all five integration suites pass.
- End to end in a real browser: a report delivered to Mailpit shows the `List-Unsubscribe` header
  and an unsubscribe link, the link renders the confirmation page for a logged-out visitor, a second
  click reports the state without changing it, the settings page shows the paused notice, and Resume
  reports restores delivery with a nonce-protected action.
- Over plain HTTP: logged-out resume attempts are refused, a forged token is refused, the sixth
  forged token from the same address is refused with 429, and the response carries `no-store` and
  `X-Robots-Tag: noindex`.
- Plugin Check 2.2.0 (all categories, experimental checks and low-severity findings included)
  reports no errors and no warnings. PHPCS clean.

## [1.0.2] - 2026-11-02

### Fixed

- The `MDVRM_VERSION` constant was left at 1.0.0 in the 1.0.1 release, so the admin
  version badge, the asset version fallback and the stored `mdvrm_version` option all
  reported the wrong version. It now matches the plugin header (1.0.2); upgrading runs
  the idempotent schema check once and records the correct version.

### Verified

- Full compatibility with WordPress 7.1.4 confirmed on a fresh install (PHP 8.3):
  ingestion, queries and stats, reports and alerts, and tracking collector integration
  suites all pass; PHPCS clean on PHP 7.4, 8.0 and 8.3. Runtime code is otherwise
  unchanged.

## [1.0.1] - 2026-09-18

First release that carries the 2026-09-15 hardening work (commits after the 1.0.0 tag) to
WordPress.org, where the 1.0.0 package was cut before it landed.

### Security

- Trusted-proxy header trust restricted to configured proxy CIDRs with CIDR validation;
  payload-size limits and metric caps on ingestion; URL/device/network normalization.

### Changed

- Versioned dashboard aggregate caches, batched retention cleanup, null-safe metrics, local-day report grouping.
- Live Monitor status badges with localized labels; settings shortcut in the Plugins list.
- Verified compatibility metadata for WordPress 7.1.1: activation, Live Monitor, stats and settings
  screens, REST ingestion endpoint and front-end collector smoke-tested on PHP 8.5.

### Added

- Developer hooks: `mdvrm_log_inserted`, `mdvrm_report_email_subject`, `mdvrm_alert_email_subject`.

## [1.0.0] - 2026-09-02

### Added

- Native WP-standard admin UI: flat hairline KPI strip, unified 32px controls, custom select chevrons
- Auto-refresh rendered as a native-feeling switch chip in the toolbar row
- Device type icons (desktop/tablet/mobile) in the log table; truncated session IDs now show an ellipsis
- Clickable session IDs in the log table filter the monitor by the full session
- Custom SVG plugin icon and wp.org marketing assets (banner 1544x500 / 772x250)
- Automated test suites under `tests/` with standalone WP harness
- CI: PHPCS matrix (PHP 7.4/8.0/8.2) and syntax-check workflow
- Settings shortcut in the Plugins list
- Developer hooks: `mdvrm_log_inserted`, `mdvrm_report_email_subject`, `mdvrm_alert_email_subject`

### Changed

- Minified production assets (`mdvrm-admin.min.css/js`, `mdvrm-collector.min.js`) with filemtime cache busting
- `Tested up to` bumped to WordPress 7.1
- Regenerated `languages/mudrava-rum.pot` (GPLv2 header, slug-corrected bug reports URL)
- Upgraded non-tracked storage from "no PII" to a precise disclosure that non-unique logged-in role labels may be stored
- Reworded metric descriptions to say LCP/navigation metrics rather than implying CLS/INP coverage
- Restricted proxy peer-address trust to configured trusted proxies and HMAC-hashed rate-limit keys
- Ensured schema checks also run during REST and front-end initialization, not only admin requests
- Dashboard/trend caches now use aggregate filter keys and versioned payloads, preventing sort-state cache fragmentation and orphaned transient churn
- Cleanup now runs in 1000-row batches, and metric columns receive indexes in the release schema so fresh installs match upgraded installs
- Local-day trend grouping uses cached timezone offsets instead of creating a `DateTimeImmutable` object for every event

### Fixed

- Fatal error on the Settings page when rendering excluded roles (`translate_user_role()` given an array)
- Fatal error when saving IPv6 trusted-proxy CIDR ranges
- Session ID filter now matches by prefix (8-char IDs shown in the table) via `LIKE`
- URL sanitization preserves explicit ports and strips query/fragment values
- Device and network values are normalized to allowed values, with unsupported values stored blank
- Incoming metrics reject non-finite values and are capped by PHP/runtime limits before storage
- Server generation time is recorded on ingestion instead of page render time
- Trend averages use valid per-metric counts, and P75 LCP uses the filtered valid row count
- Duplicate sort handlers no longer accumulate; auto-refresh uses applied filters rather than unsubmitted inputs
- Recent days are retained by the trend fetch window
- Request-state tracking and settings updates are reset between integration requests to prevent stale sampling decisions
- Scheduled reports and local-day analytics use WordPress site timezone consistently
- KPI notes and status labels are localized through the admin script payload
- Missing performance metrics now display as `-` instead of `0.00s` in dashboard KPIs, trend points, report tables, and email reports
- Single-site uninstall no longer calls multisite-only blog-switch helpers; all data is removed without a fatal error

## [0.2.0] - 2026-04-01

### Changed

- Renamed plugin from "True RUM Monitor" to "Mudrava RUM"
- Updated slug to `mudrava-rum`, prefix to `mdvrm_`, text domain to `mudrava-rum`
- Updated all class names, function names, constants, hooks, and file names

## [0.1.8] - 2026-03-20

### Added

- Live Monitor dashboard with real-time performance log viewing
- Filterable logs by session ID, URL, device type, and network type
- Sortable columns (event time, TTFB, LCP, total load)
- Performance reports with averages and P75 LCP
- Top 5 slowest pages by LCP and server generation time
- Scheduled email summaries (daily or weekly via WP-Cron)
- Manual "Send Report to Email" from the admin dashboard
- Critical TTFB alerts with configurable threshold, consecutive trigger, and cooldown
- Configurable sampling rate (100%, 50%, 10%)
- Role-based exclusion from tracking
- URL blacklist (prefix-based)
- Automatic data retention management (max records + retention days)
- REST API endpoints: `/collect`, `/logs`, `/stats`, `/send-report`
- Custom nonce authentication for public `/collect` endpoint
- Device detection: mobile, tablet, desktop
- Network type detection via Navigator API
- Country detection via Cloudflare `CF-IPCountry` header
- LCP tracking via PerformanceObserver API
- Navigation Timing API v2 with v1 fallback
- Color-coded performance indicators in admin UI
- Developer hooks: `mdvrm_loaded`, `mdvrm_should_track_request`, `mdvrm_before_insert`, `mdvrm_collector_settings`, `mdvrm_report_email_body`
- Privacy-first design: no PII, no cookies, no external services
- PHPCS/WPCS coding standards configuration
- Full uninstall cleanup (table, options, cron)

[1.0.0]: https://github.com/Mudrava/Mudrava-RUM/releases/tag/v1.0.0
[0.2.0]: https://github.com/Mudrava/Mudrava-RUM/releases/tag/v0.2.0
[0.1.8]: https://github.com/Mudrava/Mudrava-RUM/releases/tag/v0.1.8
