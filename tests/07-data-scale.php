<?php
/**
 * Data scale and aggregate boundary tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

mdvrm_reset();
global $wpdb;

$url       = 'https://e.com/audit-trend-limit/';
$event_time = gmdate( 'Y-m-d H:i:s' );
$total      = 10001;
$chunk_size = 500;

for ( $start = 0; $start < $total; $start += $chunk_size ) {
	$values = array();
	$params = array();
	$count  = min( $chunk_size, $total - $start );
	for ( $i = 0; $i < $count; $i++ ) {
		$values[] = '(%s,%s,%f)';
		$params[] = $event_time;
		$params[] = $url;
		$params[] = 1.0;
	}
	$sql = 'INSERT INTO ' . MDVRM_TABLE . ' (event_time,url,total_load) VALUES ' . implode( ',', $values );
	$wpdb->query( $wpdb->prepare( $sql, $params ) ); // phpcs:ignore WordPress.DB
}

$trend = MDVRM_DB::get_trend( array( 'url' => 'audit-trend-limit' ) );
$count = array_sum( wp_list_pluck( $trend, 'count' ) );
mdvrm_assert( 'trend includes rows beyond the old 10000 row cap', $total === $count );
mdvrm_assert( 'large trend percentile fallback returns exact value', isset( $trend[0]['p95_load'] ) && 1.0 === (float) $trend[0]['p95_load'] );

$wpdb->delete( MDVRM_TABLE, array( 'url' => $url ), array( '%s' ) ); // phpcs:ignore WordPress.DB
MDVRM_DB::bump_stats_cache();

mdvrm_summary();
