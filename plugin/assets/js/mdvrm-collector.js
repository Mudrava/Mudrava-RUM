(function () {
    'use strict';

    if (!window.fetch && !(window.navigator && typeof window.navigator.sendBeacon === 'function')) {
        return;
    }

    var cfg = window.MDVRMCollectorSettings || {};
    if (!cfg.restUrl || !cfg.nonce) {
        return;
    }

    var sessionKey = cfg.sessionKey || 'mdvrm_session_id';
    var sessionId = ensureSession();
    var lcpTime = null;
    var sent = false;
    var sending = false;
    var loadTimer = null;

    if (typeof window.PerformanceObserver === 'function') {
        try {
            var observer = new window.PerformanceObserver(function (entryList) {
                var entries = entryList.getEntries();
                var last = entries[entries.length - 1];
                if (last) {
                    lcpTime = (last.renderTime || last.loadTime || last.startTime) / 1000;
                }
            });
            observer.observe({ type: 'largest-contentful-paint', buffered: true });
        } catch (e) {
            lcpTime = null;
        }
    }

    function validSession(value) {
        return typeof value === 'string' && value.length > 0 && value.length <= 64 && /^[a-zA-Z0-9-]+$/.test(value);
    }

    function ensureSession() {
        try {
            var existing = sessionStorage.getItem(sessionKey);
            if (validSession(existing)) {
                return existing;
            }
            var id = generateId();
            sessionStorage.setItem(sessionKey, id);
            var stored = sessionStorage.getItem(sessionKey);
            return validSession(stored) ? stored : id;
        } catch (e) {
            return generateId();
        }
    }

    function generateId() {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
            var bytes = new Uint8Array(16);
            window.crypto.getRandomValues(bytes);
            bytes[6] = (bytes[6] & 0x0f) | 0x40;
            bytes[8] = (bytes[8] & 0x3f) | 0x80;
            var hex = '';
            for (var i = 0; i < bytes.length; i++) {
                hex += bytes[i].toString(16).padStart(2, '0');
            }
            return 'mdvrm-' + hex + '-' + Date.now();
        }
        var a = Math.floor(Math.random() * 1e9).toString(36);
        var b = Math.floor(Math.random() * 1e9).toString(36);
        var c = Math.floor(Math.random() * 1e9).toString(36);
        return 'mdvrm-' + a + b + c + '-' + Date.now();
    }

    function seconds(value) {
        value = Number(value);
        return isFinite(value) && value > 0 ? value / 1000 : 0;
    }

    function navigationStart(entry) {
        var start = 0;
        if (typeof entry.navigationStart === 'number') {
            start = entry.navigationStart;
        } else if (typeof entry.startTime === 'number') {
            start = entry.startTime;
        } else if (typeof entry.fetchStart === 'number') {
            start = entry.fetchStart;
        }
        start = Number(start);
        return isFinite(start) && start >= 0 ? start : 0;
    }

    function getNavigationTimings() {
        if (!window.performance) {
            return { ttfb: 0, load: 0, documentDuration: 0 };
        }

        var nav = null;
        if (typeof window.performance.getEntriesByType === 'function') {
            try {
                var entries = window.performance.getEntriesByType('navigation');
                nav = entries && entries[0];
            } catch (e) {
                nav = null;
            }
        }

        if (nav) {
            var start = navigationStart(nav);
            return {
                ttfb: seconds(nav.responseStart - start),
                load: seconds(nav.loadEventEnd - start),
                documentDuration: seconds(nav.responseEnd - start)
            };
        }

        var timing = window.performance.timing;
        if (timing) {
            var legacyStart = Number(timing.navigationStart) || 0;
            return {
                ttfb: seconds(timing.responseStart - legacyStart),
                load: seconds(timing.loadEventEnd - legacyStart),
                documentDuration: seconds(timing.responseEnd - legacyStart)
            };
        }

        return { ttfb: 0, load: 0, documentDuration: 0 };
    }

    function cleanPageUrl() {
        try {
            var parser = document.createElement('a');
            parser.href = window.location.href;
            if (parser.protocol && parser.host) {
                return parser.protocol + '//' + parser.host + (parser.pathname || '/');
            }
        } catch (e) {
            // Fall through to a conservative string cleanup.
        }
        return String(window.location.href || '').split('#')[0].split('?')[0];
    }

    function deviceType() {
        var ua = window.navigator && window.navigator.userAgent ? window.navigator.userAgent : '';
        if (/Mobi|Android.*Mobile|iPhone|iPod/i.test(ua)) {
            return 'mobile';
        }
        if (/iPad|Android(?!.*Mobile)|Tablet/i.test(ua)) {
            return 'tablet';
        }
        return 'desktop';
    }

    function getConnection() {
        var nav = window.navigator || {};
        return nav.connection || nav.mozConnection || nav.webkitConnection || null;
    }

    function connectionType() {
        var connection = getConnection();
        return connection && connection.effectiveType ? connection.effectiveType : '';
    }

    function numberOrZero(value) {
        value = Number(value);
        return isFinite(value) && value > 0 ? value : 0;
    }

    function sendPayload() {
        if (sent || sending || !window.navigator) {
            return;
        }

        var connection = getConnection();
        if (connection && connection.saveData) {
            return;
        }

        var timings = getNavigationTimings();
        if (!timings || timings.load <= 0) {
            return;
        }

        var serverTime = numberOrZero(cfg.server && cfg.server.time);
        if (serverTime > 0 && timings.documentDuration > 0 && serverTime > timings.documentDuration + 0.05) {
            serverTime = 0;
        }

        var payload = {
            url: cleanPageUrl(),
            server_time: serverTime,
            ttfb: numberOrZero(timings.ttfb),
            lcp: numberOrZero(lcpTime),
            total_load: numberOrZero(timings.load),
            memory_peak: numberOrZero(cfg.server && cfg.server.memoryPeak),
            device: deviceType(),
            net: connectionType(),
            country: cfg.server && cfg.server.country ? cfg.server.country : '',
            session_id: sessionId
        };

        sending = true;
        if (window.fetch) {
            var request;
            try {
                request = window.fetch(cfg.restUrl, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-MDVRM-Nonce': cfg.nonce
                    },
                    body: JSON.stringify(payload),
                    keepalive: true
                });
            } catch (e) {
                sending = false;
                return;
            }

            if (!request || typeof request.then !== 'function') {
                sending = false;
                return;
            }

            request.then(function (response) {
                sending = false;
                sent = !!(response && (response.ok || (response.status >= 200 && response.status < 300)));
            }, function () {
                sending = false;
                sent = false;
            });
            return;
        }

        if (typeof window.navigator.sendBeacon === 'function' && window.Blob) {
            try {
                var beaconPayload = {};
                Object.keys(payload).forEach(function (key) {
                    beaconPayload[key] = payload[key];
                });
                beaconPayload.mdvrm_token = cfg.nonce;
                var blob = new window.Blob([JSON.stringify(beaconPayload)], { type: 'application/json' });
                sent = window.navigator.sendBeacon(cfg.restUrl, blob) === true;
            } catch (e) {
                sent = false;
            }
        }
        sending = false;
    }

    function onLoaded() {
        if (loadTimer !== null) {
            return;
        }
        loadTimer = window.setTimeout(sendPayload, 3000);
    }

    if (document.readyState === 'complete') {
        onLoaded();
    } else {
        window.addEventListener('load', onLoaded);
    }

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') {
            sendPayload();
        }
    });
    window.addEventListener('pagehide', sendPayload);
})();
