<?php
/**
 * SQL trend percentile interpolation tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

mdvrm_reset();
$event_time = gmdate( 'Y-m-d H:i:s' );
for ( $i = 1; $i <= 4; $i++ ) {
	MDVRM_DB::insert(
		array(
			'event_time' => $event_time,
			'url'        => 'https://e.com/sql-percentile/' . $i . '/',
			'total_load' => $i,
			'session_id' => 'sql-p95',
		)
	);
}
MDVRM_DB::insert(
	array(
		'event_time' => $event_time,
		'url'        => 'https://e.com/sql-percentile/empty/',
		'total_load' => 0,
		'session_id' => 'sql-empty',
	)
);

global $wpdb;
$filters = new ReflectionMethod( 'MDVRM_DB', 'build_filters' );
$filters->setAccessible( true );
$local_day = new ReflectionMethod( 'MDVRM_DB', 'local_day' );
$local_day->setAccessible( true );
$sql_percentile = new ReflectionMethod( 'MDVRM_DB', 'trend_percentile_sql' );
$sql_percentile->setAccessible( true );

list( $where, $params ) = $filters->invoke( null, array( 'session_id' => 'sql-p95' ) );
$where .= ' AND id <= %d';
$params[] = (int) $wpdb->get_var( 'SELECT MAX(id) FROM ' . MDVRM_TABLE );
$day = $local_day->invoke( null, $event_time );
$value = $sql_percentile->invoke( null, $where, $params, $day );
mdvrm_assert( 'SQL percentile interpolates between adjacent values', abs( 3.85 - $value ) < 0.0001 );

list( $empty_where, $empty_params ) = $filters->invoke( null, array( 'session_id' => 'sql-empty' ) );
$empty_where .= ' AND id <= %d';
$empty_params[] = (int) $wpdb->get_var( 'SELECT MAX(id) FROM ' . MDVRM_TABLE );
$empty_value = $sql_percentile->invoke( null, $empty_where, $empty_params, $day );
mdvrm_assert( 'SQL percentile returns null without valid loads', null === $empty_value );

mdvrm_summary();
