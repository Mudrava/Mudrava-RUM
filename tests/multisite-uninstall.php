<?php
/**
 * Multisite table isolation and uninstall tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

if ( ! is_multisite() ) {
	WP_CLI::error( 'This suite requires a multisite stand.' );
}

global $wpdb;
$original_blog = get_current_blog_id();
$blog_ids      = $wpdb->get_col( "SELECT blog_id FROM {$wpdb->blogs}" );
$records       = array();

foreach ( $blog_ids as $blog_id ) {
	switch_to_blog( (int) $blog_id );
	MDVRM_DB::create_table();
	$row_id = MDVRM_DB::insert(
		array(
			'url'        => 'https://e.com/multisite/' . $blog_id . '/',
			'total_load' => 1,
		)
	);
	update_option( 'mdvrm_settings', array( 'marker' => (int) $blog_id ) );
	add_option( '_transient_mdvrm_rl_audit_' . $blog_id, 'delete', '', 'no' );
	add_option( 'Xtransient_mdvrm_rl_audit_' . $blog_id, 'keep', '', 'no' );
	$records[ $blog_id ] = array(
		'table'  => MDVRM_DB::table(),
		'row_id' => $row_id,
	);
	restore_current_blog();
}

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	define( 'WP_UNINSTALL_PLUGIN', true );
}
require MDVRM_PLUGIN_DIR . 'uninstall.php';

mdvrm_assert( 'uninstall restores original blog context', get_current_blog_id() === $original_blog );

foreach ( $records as $blog_id => $record ) {
	switch_to_blog( (int) $blog_id );
	$table_exists = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $record['table'] ) );
	mdvrm_assert( 'blog ' . $blog_id . ' table is dropped', $table_exists !== $record['table'] );
	mdvrm_assert( 'blog ' . $blog_id . ' settings are deleted', false === get_option( 'mdvrm_settings', false ) );
	mdvrm_assert( 'blog ' . $blog_id . ' intended transient is deleted', false === get_option( '_transient_mdvrm_rl_audit_' . $blog_id, false ) );
	mdvrm_assert( 'blog ' . $blog_id . ' lookalike option is preserved', 'keep' === get_option( 'Xtransient_mdvrm_rl_audit_' . $blog_id, false ) );
	delete_option( 'Xtransient_mdvrm_rl_audit_' . $blog_id );
	restore_current_blog();
}

mdvrm_summary();
