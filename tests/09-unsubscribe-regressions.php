<?php
/**
 * Unsubscribe persistence and eviction tests.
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
$unsub  = $plugin->unsubscribe();

update_option( MDVRM_Unsubscribe::SECRET_OPTION, 'invalid' );
$secret = MDVRM_Unsubscribe::secret();
mdvrm_assert( 'invalid secret is replaced', 1 === preg_match( '/^[a-f0-9]{64}$/', $secret ) && $secret === get_option( MDVRM_Unsubscribe::SECRET_OPTION ) );

add_option( MDVRM_Unsubscribe::OPTOUT_OPTION, array(), '', 'no' );
$fired    = 0;
$listener = function () use ( &$fired ) {
	$fired++;
};
$fail_write = function ( $value, $old_value ) {
	return $old_value;
};
add_filter( 'pre_update_option_' . MDVRM_Unsubscribe::OPTOUT_OPTION, $fail_write, 10, 2 );
add_action( 'mdvrm_unsubscribed', $listener );
$result = $unsub->opt_out( 'failed-write@example.com' );
remove_action( 'mdvrm_unsubscribed', $listener );
remove_filter( 'pre_update_option_' . MDVRM_Unsubscribe::OPTOUT_OPTION, $fail_write );
mdvrm_assert( 'failed opt-out write returns false', false === $result );
mdvrm_assert( 'failed opt-out write does not fire hook', 0 === $fired );

$plugin->settings()->update( array( 'alert_recipient' => 'failed-write@example.com' ) );
$unsub->reset_cache();
add_filter( 'pre_update_option_' . MDVRM_Unsubscribe::OPTOUT_OPTION, $fail_write, 10, 2 );
$out = $unsub->process_unsubscribe( MDVRM_Unsubscribe::token( 'failed-write@example.com' ), true, '198.51.100.91' );
remove_filter( 'pre_update_option_' . MDVRM_Unsubscribe::OPTOUT_OPTION, $fail_write );
mdvrm_assert( 'failed endpoint write returns 500', 500 === $out['status'] );

$map = array();
for ( $i = 0; $i < MDVRM_Unsubscribe::MAX_OPTOUTS; $i++ ) {
	$map[ sprintf( 'user%02d@example.com', $i ) ] = 0 === $i ? 10000 : ( MDVRM_Unsubscribe::MAX_OPTOUTS - 1 === $i ? 1 : $i + 1 );
}
update_option( MDVRM_Unsubscribe::OPTOUT_OPTION, $map );
$unsub->reset_cache();
$cap = function () {
	return MDVRM_Unsubscribe::MAX_OPTOUTS;
};
add_filter( 'mdvrm_optout_max', $cap );
$unsub->opt_out( 'newest@example.com' );
$stored = $unsub->optouts();
mdvrm_assert( 'eviction keeps newest timestamp', isset( $stored['user00@example.com'] ) );
mdvrm_assert( 'eviction removes oldest timestamp', ! isset( $stored['user49@example.com'] ) );
mdvrm_assert( 'eviction keeps new recipient', isset( $stored['newest@example.com'] ) );
remove_filter( 'mdvrm_optout_max', $cap );

delete_option( MDVRM_Unsubscribe::OPTOUT_OPTION );
$unsub->reset_cache();
mdvrm_summary();
