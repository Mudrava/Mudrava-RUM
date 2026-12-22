<?php
/**
 * REST boundary and malformed input tests.
 *
 * @package MudravaRUM
 */
// phpcs:ignoreFile

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/helpers.php';

class MDVRM_Audit_Request extends WP_REST_Request {
	public $json_parse_calls = 0;

	public function parse_json_params() {
		$this->json_parse_calls++;
		return parent::parse_json_params();
	}
}

mdvrm_reset();
mdvrm_routes();
wp_set_current_user( 0 );
$_SERVER['REMOTE_ADDR'] = '198.51.100.80';
$nonce                  = wp_create_nonce( 'mdvrm_collect' );
$_SERVER['HTTP_X_MDVRM_NONCE'] = $nonce;

$request = new MDVRM_Audit_Request( 'POST', '/mudrava-rum/v1/collect' );
$request->set_header( 'Content-Type', 'application/json' );
$request->set_header( 'X-MDVRM-Nonce', $nonce );
$request->set_body(
	wp_json_encode(
		array(
			'total_load' => 1,
			'padding'    => str_repeat( 'x', 70000 ),
		)
	)
);
$response = rest_do_request( $request );
if ( 413 !== (int) $response->get_status() || 0 !== $request->json_parse_calls ) {
	WP_CLI::line( 'DEBUG oversized status=' . $response->get_status() . ' calls=' . $request->json_parse_calls . ' data=' . wp_json_encode( $response->get_data() ) );
}
mdvrm_assert( 'oversized request returns 413', 413 === (int) $response->get_status() );
mdvrm_assert( 'oversized request is rejected before JSON parsing', 0 === $request->json_parse_calls );

$rest = new MDVRM_REST( MDVRM_Plugin::instance() );
$url_method = new ReflectionMethod( 'MDVRM_REST', 'sanitize_page_url' );
$url_method->setAccessible( true );
$url_cases = array(
	'https://e.com/path?secret=1#frag' => 'https://e.com/path',
	'http://e.com:8080/path'           => 'http://e.com:8080/path',
	'ftp://e.com/file'                 => '',
	'javascript://e.com/x'             => '',
	'data://e.com/x'                   => '',
	'https://user:pass@e.com/private'  => 'https://e.com/private',
	'//e.com/protocol'                 => 'https://e.com/protocol',
	'https://e.com:99999/bad'          => '',
	'https://external.example/path'    => 'https://external.example/path',
);
foreach ( $url_cases as $input => $expected ) {
	$actual = 'throwable';
	try {
		$actual = $url_method->invoke( $rest, $input );
	} catch ( Throwable $error ) {
		$actual = 'throwable';
	}
	mdvrm_assert( 'URL boundary ' . $input, $expected === $actual );
}

$warning = null;
set_error_handler(
	function ( $severity, $message, $file, $line ) use ( &$warning ) {
		$warning = $message . ' at ' . $file . ':' . $line;
		return true;
	}
);
try {
	$result = mdvrm_collect(
		array(
			'url'         => array( 'https://e.com/array/' ),
			'total_load'  => 1,
			'ttfb'        => array( 1 ),
			'lcp'         => array( 1 ),
			'server_time' => array( 1 ),
			'memory_peak' => array( 1024 ),
			'device'      => array( 'mobile' ),
			'net'         => array( '4g' ),
			'country'     => array( 'US' ),
			'session_id'  => array( 'array-session' ),
		),
		$nonce
	);
} catch ( Throwable $error ) {
	$result = array( 'status' => 500 );
} finally {
	restore_error_handler();
}
mdvrm_assert( 'malformed field types are handled without warnings', 201 === $result['status'] && null === $warning );
$row = mdvrm_last_row();
if ( ! is_array( $row ) || '' !== $row['url'] || 0 !== (int) $row['memory_peak'] || '' !== $row['session_id'] ) {
	WP_CLI::line( 'DEBUG malformed row=' . wp_json_encode( $row ) );
}
mdvrm_assert( 'malformed field types produce safe empty values', is_array( $row ) && '' === $row['url'] && 0 === (int) $row['memory_peak'] && '' === $row['session_id'] );

mdvrm_summary();
