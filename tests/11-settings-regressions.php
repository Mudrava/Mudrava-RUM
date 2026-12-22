<?php
/**
 * Settings normalization and request boundary tests.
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
$settings = $plugin->settings();

update_option(
	MDVRM_Settings::OPTION_KEY,
	array(
		'limit'                => array(),
		'retention_days'       => 'invalid',
		'sample_rate'          => array(),
		'excluded_roles'       => array( array( 'administrator' ) ),
		'blacklist'            => array( array( '/cart' ) ),
		'trust_proxies'        => array( array( '127.0.0.1' ) ),
		'alert_ttfb_threshold' => array(),
		'alert_consecutive'    => 0,
		'alert_min_interval'   => 0,
		'report_schedule'      => 'invalid',
		'alert_recipient'      => array( 'invalid' ),
	)
);
$all = $settings->all();
mdvrm_assert( 'corrupted lists become flat arrays', array() === $all['excluded_roles'] && array() === $all['blacklist'] && array() === $all['trust_proxies'] );
mdvrm_assert( 'corrupted numeric values use safe defaults', 1000 === $all['limit'] && 30 === $all['retention_days'] && 0.0 === $all['sample_rate'] && 1 === $all['alert_consecutive'] && 300 === $all['alert_min_interval'] );
mdvrm_assert( 'corrupted schedule falls back to daily', 'daily' === $all['report_schedule'] );
mdvrm_assert( 'corrupted recipient does not fall back to admin email', '' === $all['alert_recipient'] );
mdvrm_assert( 'missing setting returns fallback', 'fallback' === $settings->get( 'missing_key', 'fallback' ) );

$update_ok = true;
try {
	$settings->update(
		array(
			'limit'           => array(),
			'sample_rate'     => array(),
			'alert_recipient' => array(),
		)
	);
} catch ( Throwable $error ) {
	$update_ok = false;
}
mdvrm_assert( 'malformed update values do not throw', $update_ok );

mdvrm_assert( 'IPv4 CIDR accepts valid boundary', MDVRM_Settings::valid_cidr( '192.0.2.0/24' ) );
mdvrm_assert( 'IPv4 CIDR rejects invalid bits', ! MDVRM_Settings::valid_cidr( '192.0.2.0/33' ) );
mdvrm_assert( 'IPv6 CIDR accepts valid boundary', MDVRM_Settings::valid_cidr( '2001:db8::/32' ) );
mdvrm_assert( 'IPv6 CIDR rejects bits above 128', ! MDVRM_Settings::valid_cidr( '2001:db8::/129' ) );

$plugin->settings()->update(
	array(
		'sample_rate'    => 1.0,
		'excluded_roles' => array(),
		'blacklist'      => array( '/' ),
	)
);
wp_set_current_user( 0 );
$_SERVER['REQUEST_URI'] = '/';
$plugin->reset_request_state();
mdvrm_assert( 'root blacklist excludes the whole site', false === $plugin->should_track_request() );

mdvrm_summary();
