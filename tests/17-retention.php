<?php
/**
 * FIFO retention and fallback tests.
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
$ids        = array();
for ( $i = 1; $i <= 5; $i++ ) {
	$ids[] = MDVRM_DB::insert(
		array(
			'event_time' => $event_time,
			'url'        => 'https://e.com/fifo/' . $i . '/',
			'total_load' => 1,
		)
	);
}

$atomic = new ReflectionMethod( 'MDVRM_DB', 'enforce_limit_atomic' );
$atomic->setAccessible( true );
$affected = $atomic->invoke( null, 2 );
global $wpdb;
$remaining = $wpdb->get_col( 'SELECT id FROM ' . MDVRM_TABLE . ' ORDER BY id ASC' );
mdvrm_assert( 'atomic FIFO deletes the excess rows', 3 === $affected && 2 === count( $remaining ) );
mdvrm_assert( 'atomic FIFO keeps newest ids for tied timestamps', array( $ids[3], $ids[4] ) === array_map( 'intval', $remaining ) );

for ( $i = 6; $i <= 8; $i++ ) {
	$ids[] = MDVRM_DB::insert(
		array(
			'event_time' => $event_time,
			'url'        => 'https://e.com/fifo/' . $i . '/',
			'total_load' => 1,
		)
	);
}
$batched = new ReflectionMethod( 'MDVRM_DB', 'enforce_limit_batched' );
$batched->setAccessible( true );
$batched->invoke( null, 2 );
$remaining = $wpdb->get_col( 'SELECT id FROM ' . MDVRM_TABLE . ' ORDER BY id ASC' );
mdvrm_assert( 'batched fallback also keeps newest rows', 2 === count( $remaining ) && array( $ids[6], $ids[7] ) === array_map( 'intval', $remaining ) );

mdvrm_summary();
