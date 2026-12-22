<?php
/**
 * Percentile method and cache context tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

mdvrm_reset();
$insert = function ( $session, $lcp ) {
	return MDVRM_DB::insert(
		array(
			'url'         => 'https://e.com/percentile/',
			'lcp'         => $lcp,
			'total_load'  => 1,
			'session_id'  => $session,
			'event_time'  => gmdate( 'Y-m-d H:i:s' ),
		)
	);
};

for ( $i = 1; $i <= 8; $i++ ) {
	$insert( 'p75-eight', $i );
}
for ( $i = 1; $i <= 4; $i++ ) {
	$insert( 'p75-four', $i );
}

$stats8 = MDVRM_DB::get_stats( array( 'session_id' => 'p75-eight' ) );
$stats4 = MDVRM_DB::get_stats( array( 'session_id' => 'p75-four' ) );
mdvrm_assert( 'nearest rank P75 for eight values', 6.0 === $stats8['p75_lcp'] );
mdvrm_assert( 'nearest rank P75 for four values', 3.0 === $stats4['p75_lcp'] );

$legacy = function () {
	return 'legacy-floor';
};
add_filter( 'mdvrm_p75_percentile_method', $legacy );
$legacy_stats = MDVRM_DB::get_stats( array( 'session_id' => 'p75-eight' ) );
mdvrm_assert( 'legacy floor method remains available', 7.0 === $legacy_stats['p75_lcp'] );
remove_filter( 'mdvrm_p75_percentile_method', $legacy );

$nearest_again = MDVRM_DB::get_stats( array( 'session_id' => 'p75-eight' ) );
mdvrm_assert( 'percentile method changes cache key', 6.0 === $nearest_again['p75_lcp'] );

mdvrm_summary();
