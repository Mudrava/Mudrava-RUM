<?php
/**
 * Rate limiter behavior tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

mdvrm_reset();
mdvrm_routes();
wp_set_current_user( 0 );
$_SERVER['REMOTE_ADDR'] = '198.51.100.120';
$nonce                  = wp_create_nonce( 'mdvrm_collect' );
$statuses               = array();

for ( $i = 1; $i <= MDVRM_REST::RATE_LIMIT + 1; $i++ ) {
	$result = mdvrm_collect(
		array(
			'url'        => 'https://e.com/rate-limit/',
			'total_load' => 1,
			'session_id' => 'rate-' . $i,
		),
		$nonce
	);
	$statuses[] = $result['status'];
}

mdvrm_assert( 'first 60 requests are allowed', array_fill( 0, MDVRM_REST::RATE_LIMIT, 201 ) === array_slice( $statuses, 0, MDVRM_REST::RATE_LIMIT ) );
mdvrm_assert( 'request 61 is blocked', 429 === $statuses[ MDVRM_REST::RATE_LIMIT ] );

$_SERVER['REMOTE_ADDR'] = '198.51.100.121';
$result = mdvrm_collect(
	array(
		'url'        => 'https://e.com/rate-limit-other/',
		'total_load' => 1,
		'session_id' => 'rate-other',
	),
	$nonce
);
mdvrm_assert( 'different client has a separate bucket', 201 === $result['status'] );

$key = 'mdvrm_rl_audit_' . wp_generate_password( 16, false );
$count = MDVRM_REST::increment_rate_limit( $key, 120 );
mdvrm_assert( 'rate counter persists as a transient', 1 === $count && 1 === (int) get_transient( $key ) );

$ip     = '198.51.100.122';
$expected = 'mdvrm_rl_' . hash_hmac( 'sha256', 'unsub:' . $ip, wp_salt( 'auth' ) );
mdvrm_assert( 'unsubscribe attempt key uses the configured window', $expected === MDVRM_Plugin::instance()->unsubscribe()->attempt_key( $ip ) );

mdvrm_summary();
