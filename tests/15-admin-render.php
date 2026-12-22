<?php
/**
 * Admin server rendering tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

mdvrm_reset();
wp_set_current_user( 1 );
$plugin = MDVRM_Plugin::instance();
$admin  = new MDVRM_Admin( $plugin );

$plugin->settings()->update( array( 'report_schedule' => 'daily' ) );
ob_start();
$admin->render_live();
$daily = ob_get_clean();
mdvrm_assert( 'daily schedule selects 24 hour period without JavaScript', 1 === preg_match( '/<option value="1" selected=\'selected\'>/', $daily ) );

$plugin->settings()->update( array( 'report_schedule' => 'weekly' ) );
ob_start();
$admin->render_live();
$weekly = ob_get_clean();
mdvrm_assert( 'weekly schedule selects 7 day period without JavaScript', 1 === preg_match( '/<option value="7" selected=\'selected\'>/', $weekly ) );

mdvrm_summary();
