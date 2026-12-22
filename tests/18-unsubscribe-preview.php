<?php
/**
 * Unsubscribe preview and Fetch Metadata tests.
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
$plugin->settings()->update( array( 'alert_recipient' => 'preview@example.com' ) );
$unsub = $plugin->unsubscribe();
$token = MDVRM_Unsubscribe::token( 'preview@example.com' );
$method = new ReflectionMethod( 'MDVRM_Unsubscribe', 'is_human_navigation' );
$method->setAccessible( true );

$cases = array(
	'normal navigation' => array( array( 'HTTP_SEC_FETCH_DEST' => 'document', 'HTTP_SEC_FETCH_MODE' => 'navigate' ), true ),
	'empty destination' => array( array( 'HTTP_SEC_FETCH_DEST' => 'empty' ), false ),
	'prefetch mode' => array( array( 'HTTP_SEC_FETCH_MODE' => 'prefetch' ), false ),
	'image destination' => array( array( 'HTTP_SEC_FETCH_DEST' => 'image' ), false ),
	'legacy preview header' => array( array( 'HTTP_X_PURPOSE' => 'preview' ), false ),
);

foreach ( $cases as $label => $case ) {
	list( $server, $expected ) = $case;
	$human = $method->invoke( $unsub, $server );
	mdvrm_assert( $label . ' classification', $expected === $human );
	if ( ! $expected ) {
		$out = $unsub->process_unsubscribe( $token, $human, '198.51.100.140' );
		mdvrm_assert( $label . ' does not change opt-out state', ! $out['changed'] && ! $unsub->is_opted_out( 'preview@example.com' ) );
	}
}

mdvrm_summary();
