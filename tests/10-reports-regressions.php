<?php
/**
 * Report and alert failure handling tests.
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
$plugin->settings()->update(
	array(
		'alert_recipient'      => 'alerts@example.com',
		'alert_ttfb_threshold' => 2.0,
		'alert_consecutive'    => 2,
		'alert_min_interval'   => 300,
	)
);
delete_option( 'mdvrm_ttfb_streak' );
delete_option( 'mdvrm_last_alert_ts' );
$GLOBALS['mdvrm_mail'] = array();

$fail_mail = function ( $return, $atts ) {
	return false;
};
add_filter( 'pre_wp_mail', $fail_mail, 10, 2 );
$plugin->reports()->track_ttfb_sample( 3.0 );
$plugin->reports()->track_ttfb_sample( 3.0 );
remove_filter( 'pre_wp_mail', $fail_mail );
$GLOBALS['mdvrm_mail'] = array();

mdvrm_assert( 'failed alert keeps streak', 2 === (int) get_option( 'mdvrm_ttfb_streak' ) );
mdvrm_assert( 'failed alert does not start cooldown', ! get_option( 'mdvrm_last_alert_ts' ) );
mdvrm_assert( 'failed alert does not capture a sent message', 0 === count( $GLOBALS['mdvrm_mail'] ) );

$plugin->reports()->track_ttfb_sample( 3.0 );
mdvrm_assert( 'successful retry sends alert', 1 === count( $GLOBALS['mdvrm_mail'] ) );
mdvrm_assert( 'successful alert resets streak', 0 === (int) get_option( 'mdvrm_ttfb_streak' ) );
mdvrm_assert( 'successful alert starts cooldown', (bool) get_option( 'mdvrm_last_alert_ts' ) );

update_option( 'mdvrm_last_report_ts', time() - 10 * DAY_IN_SECONDS );
$GLOBALS['mdvrm_mail'] = array();
$sent = $plugin->reports()->send_report( true );
$mail = end( $GLOBALS['mdvrm_mail'] );
$format = new ReflectionMethod( 'MDVRM_Reports', 'format_timestamp' );
$format->setAccessible( true );
$expected_period = $format->invoke( $plugin->reports(), time() - DAY_IN_SECONDS );
mdvrm_assert( 'manual report sends for period verification', $sent && is_array( $mail ) );
mdvrm_assert( 'report period starts at the rolling window start', is_array( $mail ) && false !== strpos( $mail['message'], 'Period: since ' . $expected_period ) );

mdvrm_summary();
