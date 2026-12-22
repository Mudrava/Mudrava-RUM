<?php
/**
 * Trusted country header tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

mdvrm_reset();
$plugin = MDVRM_Plugin::instance();
$_SERVER['HTTP_CF_IPCOUNTRY'] = 'us';

$_SERVER['REMOTE_ADDR'] = '203.0.113.10';
$plugin->settings()->update( array( 'trust_cf' => 0 ) );
$context = $plugin->get_server_context();
mdvrm_assert( 'country header is ignored when Cloudflare trust is off', '' === $context['country'] );

$plugin->settings()->update( array( 'trust_cf' => 1, 'trust_proxies' => array() ) );
$context = $plugin->get_server_context();
mdvrm_assert( 'country header is ignored from an untrusted public peer', '' === $context['country'] );

$plugin->settings()->update( array( 'trust_proxies' => array( '203.0.113.10' ) ) );
$context = $plugin->get_server_context();
mdvrm_assert( 'country header is accepted from a configured proxy', 'US' === $context['country'] );

$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$plugin->settings()->update( array( 'trust_proxies' => array() ) );
$context = $plugin->get_server_context();
mdvrm_assert( 'country header is accepted from a local trusted proxy', 'US' === $context['country'] );

$_SERVER['HTTP_CF_IPCOUNTRY'] = 'invalid';
$context = $plugin->get_server_context();
mdvrm_assert( 'invalid country value is dropped', '' === $context['country'] );

mdvrm_summary();
