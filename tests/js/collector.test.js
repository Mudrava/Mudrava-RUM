const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function registerCollectorTests(source, label) {
	const caseTest = (name, fn) => test(`${label}: ${name}`, fn);

function createEnvironment(options = {}) {
	const listeners = {};
	const timers = [];
	const fetchCalls = [];
	const beaconCalls = [];
	const values = new Map();
	const navigation = options.navigation || {
		navigationStart: 1000,
		startTime: 0,
		requestStart: 1100,
		responseStart: 1300,
		responseEnd: 1400,
		loadEventEnd: 1800,
	};
	const timing = options.timing || {
		navigationStart: 1000,
		requestStart: 1100,
		responseStart: 1300,
		loadEventEnd: 1800,
	};

	if (options.storage) {
		for (const [key, value] of Object.entries(options.storage)) {
			values.set(key, value);
		}
	}

	const context = {
		console,
		Date,
		Math,
		JSON,
		Number,
		String,
		Array,
		Object,
		Uint8Array,
		isFinite,
		isNaN,
		URL,
		Blob: class Blob {
			constructor(parts, options) {
				this.parts = parts;
				this.options = options;
			}
		},
		setTimeout(callback, delay) {
			timers.push({ callback, delay });
			return timers.length;
		},
		clearTimeout() {},
	};

	context.navigator = {
		userAgent: options.userAgent || 'Desktop',
		connection: options.connection === undefined ? { effectiveType: '4g' } : options.connection,
		mozConnection: options.mozConnection,
		webkitConnection: options.webkitConnection,
		sendBeacon(url, body) {
			beaconCalls.push({ url, body });
			return options.beaconResult === undefined ? true : options.beaconResult;
		},
	};
	const hasOption = (key) => Object.prototype.hasOwnProperty.call(options, key);
	context.performance = hasOption('performance') ? options.performance : {
		getEntriesByType(type) {
			return type === 'navigation' ? [navigation] : [];
		},
		timing,
	};
	context.sessionStorage = {
		getItem(key) {
			return values.has(key) ? values.get(key) : null;
		},
		setItem(key, value) {
			values.set(key, String(value));
		},
	};
	context.document = {
		readyState: 'complete',
		visibilityState: 'visible',
		createElement(tag) {
			if (tag === 'a') {
				return {
					set href(value) {
						const parsed = new URL(value);
						this.protocol = parsed.protocol;
						this.host = parsed.host;
						this.pathname = parsed.pathname;
					},
				};
			}
			return {};
		},
		addEventListener(event, callback) {
			listeners[`document:${event}`] = listeners[`document:${event}`] || [];
			listeners[`document:${event}`].push(callback);
		},
	};
	context.fetch = hasOption('fetch') ? options.fetch : ((url, init) => {
		fetchCalls.push({ url, init });
		return Promise.resolve({ ok: true, status: 201 });
	});
	context.PerformanceObserver = hasOption('performanceObserver') ? options.performanceObserver : class {
		constructor(callback) {
			this.callback = callback;
		}
		observe() {}
		disconnect() {}
	};
	context.MDVRMCollectorSettings = {
		restUrl: 'https://example.test/wp-json/mudrava-rum/v1/collect',
		nonce: 'testnonce',
		server: { time: 0.1, memoryPeak: 1024, country: 'US' },
		sessionKey: 'mdvrm_session_id',
	};
	context.window = context;
	context.window.location = { href: options.href || 'https://example.test/path?token=secret#fragment' };
	context.window.addEventListener = (event, callback) => {
		listeners[event] = listeners[event] || [];
		listeners[event].push(callback);
	};
	context.window.crypto = options.crypto;

	vm.createContext(context);
	vm.runInContext(source, context);

	return {
		context,
		listeners,
		timers,
		fetchCalls,
		beaconCalls,
		values,
		async flush() {
			await new Promise((resolve) => setImmediate(resolve));
			await new Promise((resolve) => setImmediate(resolve));
		},
		async send() {
			assert.ok(timers.length > 0, 'load timer was registered');
			timers[0].callback();
			await this.flush();
		},
	};
}

caseTest('uses navigation start and removes query and fragment', async () => {
	const env = createEnvironment();
	await env.send();
	assert.equal(env.fetchCalls.length, 1);
	const payload = JSON.parse(env.fetchCalls[0].init.body);
	assert.equal(payload.url, 'https://example.test/path');
	assert.equal(payload.ttfb, 0.3);
	assert.equal(payload.total_load, 0.8);
});

caseTest('uses zero startTime instead of fetchStart', async () => {
	const env = createEnvironment({
		navigation: {
			startTime: 0,
			fetchStart: 1000,
			requestStart: 2000,
			responseStart: 10000,
			responseEnd: 11000,
			loadEventEnd: 20000,
		},
	});
	await env.send();
	const payload = JSON.parse(env.fetchCalls[0].init.body);
	assert.equal(payload.ttfb, 10);
	assert.equal(payload.total_load, 20);
});

caseTest('falls back to legacy timing when navigation entries are unavailable', async () => {
	const env = createEnvironment({
		performance: { timing: {
			navigationStart: 1000,
			requestStart: 1100,
			responseStart: 1300,
			loadEventEnd: 1800,
		} },
	});
	await env.send();
	assert.equal(env.fetchCalls.length, 1);
	const payload = JSON.parse(env.fetchCalls[0].init.body);
	assert.equal(payload.ttfb, 0.3);
	assert.equal(payload.total_load, 0.8);
});

caseTest('does not throw when performance API is absent', async () => {
	const env = createEnvironment({ performance: undefined });
	await assert.doesNotReject(() => env.send());
	assert.equal(env.fetchCalls.length, 0);
});

caseTest('honors saveData on connection aliases', async () => {
	const env = createEnvironment({
		connection: null,
		mozConnection: { saveData: true, effectiveType: '3g' },
	});
	await env.send();
	assert.equal(env.fetchCalls.length, 0);
});

caseTest('replaces malformed session storage values', async () => {
	const env = createEnvironment({ storage: { mdvrm_session_id: 'not valid' } });
	await env.send();
	const payload = JSON.parse(env.fetchCalls[0].init.body);
	assert.match(payload.session_id, /^[a-zA-Z0-9-]{1,64}$/);
	assert.notEqual(payload.session_id, 'not valid');
});

caseTest('allows a later event after a failed fetch', async () => {
	let calls = 0;
	const env = createEnvironment({
		fetch(url, init) {
			calls++;
			env.fetchCalls.push({ url, init });
			return Promise.reject(new Error('offline'));
		},
	});
	await env.send();
	assert.equal(calls, 1);
	env.listeners.pagehide[0]();
	await env.flush();
	assert.equal(calls, 2);
});

caseTest('uses sendBeacon with the nonce when fetch is unavailable', async () => {
	const env = createEnvironment({ fetch: null });
	await env.send();
	assert.equal(env.beaconCalls.length, 1);
	const body = JSON.parse(env.beaconCalls[0].body.parts[0]);
	assert.equal(body.mdvrm_token, 'testnonce');
	assert.equal(body.url, 'https://example.test/path');
});
}

for (const file of ['mdvrm-collector.js', 'mdvrm-collector.min.js']) {
	const source = fs.readFileSync(path.join(__dirname, '../../plugin/assets/js', file), 'utf8');
	registerCollectorTests(source, file);
}
