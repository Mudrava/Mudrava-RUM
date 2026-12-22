<?php
/**
 * Atomic database counter interleaving test.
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
mysqli_report( MYSQLI_REPORT_OFF );
$second = new mysqli( DB_HOST, DB_USER, DB_PASSWORD, DB_NAME );
mdvrm_assert( 'second database connection is available', ! $second->connect_errno );
if ( $second->connect_errno ) {
	mdvrm_summary();
}

$key     = 'mdvrm_rl_atomic_' . wp_generate_password( 16, false );
$option  = '_transient_' . $key;
$sql     = 'INSERT INTO %i (option_name, option_value, autoload) VALUES (%s, 1, %s) ON DUPLICATE KEY UPDATE option_value = option_value + 1';
$prepared = $wpdb->prepare( $sql, $wpdb->options, $option, 'no' );

for ( $i = 1; $i <= 60; $i++ ) {
	if ( 0 === $i % 2 ) {
		$second->query( $prepared );
	} else {
		$wpdb->query( $prepared );
	}
}
$count = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT option_value FROM %i WHERE option_name = %s', $wpdb->options, $option ) );
mdvrm_assert( 'interleaved connections preserve all 60 increments', 60 === $count );

$wpdb->query( $prepared );
$count = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT option_value FROM %i WHERE option_name = %s', $wpdb->options, $option ) );
mdvrm_assert( 'next atomic increment is visible as 61', 61 === $count );

$second->close();
$wpdb->delete( $wpdb->options, array( 'option_name' => $option ) );
mdvrm_summary();
