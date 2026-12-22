<?php
/**
 * Aggregate cache context tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

mdvrm_reset();
$cache_args = new ReflectionMethod( 'MDVRM_DB', 'cache_args' );
$cache_args->setAccessible( true );
$build_key = new ReflectionMethod( 'MDVRM_DB', 'build_cache_key' );
$build_key->setAccessible( true );

$args = array( 'days' => 7 );
$first = $build_key->invoke( null, 'stats', $cache_args->invoke( null, $args, '1' ) );
$snapshot = array(
	'timezone_string' => get_option( 'timezone_string' ),
	'gmt_offset'      => get_option( 'gmt_offset' ),
);

try {
	update_option( 'timezone_string', 'Europe/Moscow' );
	update_option( 'gmt_offset', 3 );
	$second = $build_key->invoke( null, 'stats', $cache_args->invoke( null, $args, '1' ) );
	mdvrm_assert( 'timezone changes aggregate cache key', $first !== $second );
} finally {
	update_option( 'timezone_string', $snapshot['timezone_string'] );
	update_option( 'gmt_offset', $snapshot['gmt_offset'] );
}

$without_days = $cache_args->invoke( null, array(), '1' );
mdvrm_assert( 'all time queries do not get a rolling time bucket', ! isset( $without_days['_time_bucket'] ) );
mdvrm_assert( 'all time queries retain timezone context', isset( $without_days['_timezone'] ) );

mdvrm_summary();
