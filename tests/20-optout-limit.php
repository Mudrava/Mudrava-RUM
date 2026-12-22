<?php
/**
 * Configurable opt-out storage limit tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

mdvrm_reset();
$unsub = MDVRM_Plugin::instance()->unsubscribe();
for ( $i = 1; $i <= MDVRM_Unsubscribe::MAX_OPTOUTS + 15; $i++ ) {
	$unsub->opt_out( 'bulk' . $i . '@example.com' );
}
mdvrm_assert( 'default storage does not evict recipients', MDVRM_Unsubscribe::MAX_OPTOUTS + 15 === count( $unsub->optouts() ) );
mdvrm_assert( 'oldest recipient remains resolvable by default', $unsub->is_opted_out( 'bulk1@example.com' ) );

$cap = function () {
	return MDVRM_Unsubscribe::MAX_OPTOUTS;
};
add_filter( 'mdvrm_optout_max', $cap );
$unsub->opt_out( 'one-more@example.com' );
mdvrm_assert( 'positive limit enables the legacy cap', MDVRM_Unsubscribe::MAX_OPTOUTS === count( $unsub->optouts() ) );
remove_filter( 'mdvrm_optout_max', $cap );

mdvrm_summary();
