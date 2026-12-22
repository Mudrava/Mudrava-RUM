<?php
/**
 * Regression tests for audit findings.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

mdvrm_reset();
mdvrm_routes();
wp_set_current_user( 1 );

$make_row = function ( $url ) {
	return array(
		'event_time'  => gmdate( 'Y-m-d H:i:s' ),
		'url'         => $url,
		'server_time' => 0.1,
		'ttfb'        => 0.2,
		'lcp'         => 1.0,
		'total_load'  => 1.5,
		'memory_peak' => 1024,
		'device'      => 'desktop',
		'net'         => '4g',
		'country'     => 'US',
		'session_id'  => 'audit-cache',
		'user_role'   => '',
		'meta'        => array(),
	);
};

$filter = array( 'url' => 'audit-cache-probe' );
$empty  = MDVRM_DB::get_stats( $filter );
mdvrm_assert( 'cache probe starts empty', 0 === $empty['count'] );
MDVRM_DB::insert( $make_row( 'https://e.com/audit-cache-probe/' ) );
$fresh = MDVRM_DB::get_stats( $filter );
mdvrm_assert( 'insert invalidates aggregate cache', 1 === $fresh['count'] );

$sanitize = new ReflectionMethod( 'MDVRM_DB', 'sanitize_row' );
$sanitize->setAccessible( true );
$invalid_date = $sanitize->invoke(
	null,
	array( 'event_time' => '2024-02-31 10:00:00' )
);
mdvrm_assert( 'invalid calendar date is replaced', '2024-02-31 10:00:00' !== $invalid_date['event_time'] );

$nested_meta_ok = false;
try {
	$nested_meta = $sanitize->invoke( null, array( 'meta' => array( 'nested' => array( 'value' ) ) ) );
	$nested_meta_ok = is_string( $nested_meta['meta'] );
} catch ( Throwable $error ) {
	$nested_meta_ok = false;
}
mdvrm_assert( 'nested meta values do not cause a type error', $nested_meta_ok );

$nested_roles_ok = false;
try {
	MDVRM_Plugin::instance()->settings()->update(
		array( 'excluded_roles' => array( array( 'administrator' ) ) )
	);
	$nested_roles_ok = true;
} catch ( Throwable $error ) {
	$nested_roles_ok = false;
}
mdvrm_assert( 'nested role values do not cause a type error', $nested_roles_ok );

$unsafe_filter = function ( $row ) {
	$row['ttfb']       = -10;
	$row['unexpected'] = 'invalid';
	$row['meta']       = array( 'nested' => array( 'value' ) );
	return $row;
};
add_filter( 'mdvrm_before_insert', $unsafe_filter );
$filtered_id = MDVRM_DB::insert( $make_row( 'https://e.com/filter-normalization/' ) );
remove_filter( 'mdvrm_before_insert', $unsafe_filter );
$filtered_row = mdvrm_last_row();
mdvrm_assert( 'before insert filter cannot reintroduce invalid values', $filtered_id && 0.0 === (float) $filtered_row['ttfb'] && is_string( $filtered_row['meta'] ) );

global $wpdb;
$original_prefix = $wpdb->prefix;
$option_names    = array(
	'_transient_mdvrm_rl_audit',
	'Xtransient_mdvrm_rl_audit',
	'_transient_timeout_mdvrm_rl_audit',
	'Xtransient_timeout_mdvrm_rl_audit',
);
foreach ( $option_names as $option_name ) {
	delete_option( $option_name );
	add_option( $option_name, 'keep', '', 'no' );
}

$wpdb->prefix = 'audit_';
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	define( 'WP_UNINSTALL_PLUGIN', true );
}
require MDVRM_PLUGIN_DIR . 'uninstall.php';
$wpdb->prefix = $original_prefix;

mdvrm_assert( 'uninstall removes an intended transient', false === get_option( '_transient_mdvrm_rl_audit', false ) );
mdvrm_assert( 'uninstall does not remove a lookalike option', 'keep' === get_option( 'Xtransient_mdvrm_rl_audit', false ) );
mdvrm_assert( 'uninstall does not remove a lookalike timeout option', 'keep' === get_option( 'Xtransient_timeout_mdvrm_rl_audit', false ) );

foreach ( $option_names as $option_name ) {
	delete_option( $option_name );
}

mdvrm_summary();
