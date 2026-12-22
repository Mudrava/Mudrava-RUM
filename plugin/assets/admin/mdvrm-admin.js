/* Mudrava RUM admin app */
(function () {
	'use strict';

	var cfg = window.MDVRMAdminSettings || {};
	var i18n = cfg.i18n || {};

	function t(key, fallback) {
		return i18n[key] || fallback || key;
	}

	function el(tag, cls, text) {
		var n = document.createElement(tag);
		if (cls) {
			n.className = cls;
		}
		if (text !== undefined && text !== null) {
			n.textContent = String(text);
		}
		return n;
	}

	function fmt(v) {
		if (null == v || '' === v) {
			return t('noData', '\u2014');
		}
		var n = Number(v);
		return isFinite(n) ? n.toFixed(2) : t('noData', '\u2014');
	}

	function fmtSeconds(v) {
		var formatted = fmt(v);
		return formatted === t('noData', '\u2014') ? formatted : formatted + 's';
	}

	function fmtDateTime(s) {
		var d = new Date(String(s).replace(' ', 'T') + 'Z');
		if (isNaN(d.getTime())) {
			return String(s);
		}
		return d.toLocaleString();
	}

	function grade(v, good, poor) {
		v = Number(v);
		if (!isFinite(v) || v <= 0) {
			return 'na';
		}
		if (v <= good) {
			return 'good';
		}
		if (v <= poor) {
			return 'avg';
		}
		return 'poor';
	}

	var GRADES = {
		ttfb: [0.8, 1.8],
		lcp: [2.5, 4.0],
		total_load: [3.0, 5.0],
		server_time: [0.5, 1.0],
		avg_ttfb: [0.8, 1.8],
		avg_lcp: [2.5, 4.0],
		p75_lcp: [2.5, 4.0],
		avg_server: [0.5, 1.0],
		avg_load: [3.0, 5.0]
	};

	var UNKNOWN = t('unknown', 'unknown');
	var STATUS_LABELS = {
		good: t('good', 'Good'),
		avg: t('ok', 'OK'),
		poor: t('poor', 'Poor'),
		na: t('na', 'N/A')
	};
	var METRIC_LABELS = {
		avg_ttfb: t('avgTtfb', 'Avg TTFB'),
		p75_lcp: t('p75Lcp', 'P75 LCP'),
		avg_server: t('avgServer', 'Avg Server'),
		avg_load: t('avgLoad', 'Avg Total Load')
	};

	function isSafeHref(url) {
		if (typeof url !== 'string' || !url) {
			return false;
		}
		return /^(https?:\/\/|\/\/)/i.test(url);
	}

	function prettyUrl(url) {
		if (!isSafeHref(url)) {
			return url || '';
		}
		try {
			var u = new URL(url, window.location.href);
			return u.pathname + u.search;
		} catch (e) {
			return url;
		}
	}

	function api(url, params) {
		var u = new URL(url, window.location.href);
		Object.keys(params || {}).forEach(function (k) {
			if (params[k] === '' || params[k] === null || typeof params[k] === 'undefined') {
				return;
			}
			u.searchParams.set(k, params[k]);
		});
		return fetch(u.toString(), {
			credentials: 'same-origin',
			headers: { 'X-WP-Nonce': cfg.nonce }
		}).then(function (r) {
			if (!r.ok) {
				throw new Error('HTTP ' + r.status);
			}
			return r.json();
		});
	}

	function svg(tag, attrs) {
		var n = document.createElementNS('http://www.w3.org/2000/svg', tag);
		Object.keys(attrs || {}).forEach(function (k) {
			n.setAttribute(k, attrs[k]);
		});
		return n;
	}

	function addTestEmail() {
		var btn = document.getElementById('mdvrm-send-test-email');
		if (!btn || !cfg.sendReportUrl) {
			return;
		}
		btn.addEventListener('click', function () {
			if (!window.confirm(t('confirmSend', 'Send the current report to the configured email now?'))) {
				return;
			}
			btn.disabled = true;
			var label = btn.textContent;
			btn.textContent = t('loading', 'Loading…');
			fetch(cfg.sendReportUrl, {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'X-WP-Nonce': cfg.nonce }
			}).then(function (r) {
				return r.json().then(function (j) {
					return { ok: r.ok, j: j };
				});
			}).then(function (res) {
				var msg;
				if (res.ok && res.j && res.j.status === 'sent') {
					msg = t('sentOk', 'Email sent successfully.');
				} else if (res.j && res.j.message) {
					msg = res.j.message;
				} else {
					msg = t('sentFail', 'Could not send email. Check mail settings and recipient.');
				}
				window.alert(msg);
			}).catch(function () {
				window.alert(t('sentFail', 'Could not send email. Check mail settings and recipient.'));
			}).finally(function () {
				btn.disabled = false;
				btn.textContent = label;
			});
		});
	}

	function initLive() {
		var periodSel = document.getElementById('mdvrm-period');
		var autoChk = document.getElementById('mdvrm-autorefresh');
		var statusEl = document.getElementById('mdvrm-status');
		var srStatus = document.getElementById('mdvrm-live-status');
		var kpis = document.getElementById('mdvrm-kpis');
		var sessionInp = document.getElementById('mdvrm-f-session');
		var urlInp = document.getElementById('mdvrm-f-url');
		var deviceSel = document.getElementById('mdvrm-f-device');
		var netSel = document.getElementById('mdvrm-f-net');
		var applyBtn = document.getElementById('mdvrm-apply');
		var clearBtn = document.getElementById('mdvrm-clear');
		var perSel = document.getElementById('mdvrm-per-page');
		var tbody = document.getElementById('mdvrm-tbody');
		var table = document.getElementById('mdvrm-table');
		var pager = document.getElementById('mdvrm-pager');
		var exportBtn = document.getElementById('mdvrm-export-btn');
		var reportBtn = document.getElementById('mdvrm-report-open');
		var toolbar = document.querySelector('.mdvrm-toolbar');

		if (!periodSel || !tbody || !kpis || !pager || !applyBtn || !clearBtn || !perSel) {
			return;
		}

		function defaultDays() {
			return cfg && 'daily' === cfg.reportSchedule ? '1' : '7';
		}

		function loadDaysPref() {
			var fallback = defaultDays();
			try {
				var v = sessionStorage.getItem('mdvrm_days');
				return v === '0' || v === '1' || v === '7' || v === '30' ? v : fallback;
			} catch (e) {
				return fallback;
			}
		}

		var state = {
			days: loadDaysPref(),
			page: 1,
			perPage: 20,
			order: 'desc',
			orderBy: 'event_time',
			device: '',
			net: '',
			session: '',
			url: '',
			total: 0
		};
		var seq = { logs: 0, stats: 0 };

		periodSel.value = state.days;

		if (periodSel.options.length) {
			periodSel.options[1].textContent = t('last7days', 'Last 7 days');
			periodSel.options[2].textContent = t('last30days', 'Last 30 days');
		}

		var auto = { on: false, timer: null };
		var lastRows = [];

		var refreshBtn = el('button', 'button button-small', t('refresh', 'Refresh'));
		refreshBtn.type = 'button';
		if (toolbar) {
			toolbar.insertBefore(refreshBtn, statusEl || null);
		}

		function setStatus(msg) {
			if (statusEl) {
				statusEl.textContent = msg;
			}
			if (srStatus) {
				srStatus.textContent = msg;
			}
		}

		function filters() {
			var p = {
				order: state.order,
				order_by: state.orderBy,
				device: state.device,
				net: state.net,
				session_id: state.session,
				url: state.url
			};
			if (state.days && state.days !== '0') {
				p.days = state.days;
			}
			return p;
		}

		function applyFilters() {
			state.session = sessionInp ? sessionInp.value.trim() : '';
			state.url = urlInp ? urlInp.value.trim() : '';
			state.device = deviceSel ? deviceSel.value : '';
			state.net = netSel ? netSel.value : '';
		}

		function metricTd(value, key, showStatus) {
			var g = grade(value, GRADES[key][0], GRADES[key][1]);
			var td = el('td', 'mdvrm-val--' + g, fmtSeconds(value));
			td.dataset.metric = key;
			if (showStatus) {
				td.appendChild(el('span', 'mdvrm-status-cell mdvrm-status-cell--' + g, ' · ' + STATUS_LABELS[g]));
			}
			return td;
		}

		function urlCell(url) {
			var td = el('td', 'mdvrm-td-url');
			if (isSafeHref(url)) {
				var a = document.createElement('a');
				a.href = url;
				a.target = '_blank';
				a.rel = 'noopener noreferrer';
				a.textContent = prettyUrl(url) || t('badUrl', 'Invalid URL');
				a.title = url;
				td.appendChild(a);
			} else {
				td.textContent = url ? url : t('badUrl', 'Invalid URL');
			}
			return td;
		}

		var DEV_ICONS = {
			desktop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M8.5 20h7M12 16.5V20"/></svg>',
			mobile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M10.5 18.5h3"/></svg>',
			tablet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M10.5 18.5h3"/></svg>'
		};

		function devicePill(device) {
			var pill = el('span', 'mdvrm-pill');
			var key = String(device || '').toLowerCase();
			var ico = document.createElement('span');
			if (DEV_ICONS[key]) {
				ico.className = 'mdvrm-dev';
				ico.innerHTML = DEV_ICONS[key];
			} else {
				ico.className = 'mdvrm-dev mdvrm-dev--unknown';
				ico.textContent = '?';
			}
			pill.appendChild(ico);
			pill.appendChild(document.createTextNode(device ? device : UNKNOWN));
			return pill;
		}

		function renderRows(rows) {
			lastRows = rows || [];
			tbody.textContent = '';
			if (!lastRows.length) {
				var tr0 = document.createElement('tr');
				tr0.className = 'mdvrm-empty-row';
				var td0 = el('td', null, t('empty', 'No entries yet. Visit some front-end pages to collect data.'));
				td0.colSpan = 10;
				tr0.appendChild(td0);
				tbody.appendChild(tr0);
				return;
			}
			lastRows.forEach(function (row) {
				var tr = document.createElement('tr');
				tr.appendChild(el('td', 'mdvrm-td-time', fmtDateTime(row.event_time)));
				tr.appendChild(urlCell(row.url));
				tr.appendChild(metricTd(row.ttfb, 'ttfb', true));
				tr.appendChild(metricTd(row.lcp, 'lcp', true));
				tr.appendChild(metricTd(row.total_load, 'total_load', true));
				tr.appendChild(metricTd(row.server_time, 'server_time', true));
			var devTd = el('td');
			devTd.appendChild(devicePill(row.device));
			tr.appendChild(devTd);
				tr.appendChild(el('td', null, row.net ? row.net : UNKNOWN));
				tr.appendChild(el('td', null, row.country ? row.country : '—'));
				var sessTd = el('td', 'mdvrm-td-session');
				var sessSpan;
				if (row.session_id) {
					sessSpan = el('button', 'mdvrm-session-filter', String(row.session_id).slice(0, 8) + '…');
					sessSpan.type = 'button';
					sessSpan.title = row.session_id;
					sessSpan.addEventListener('click', function () {
						if (sessionInp) {
							sessionInp.value = row.session_id;
						}
						state.session = row.session_id;
						state.page = 1;
						loadAll();
					});
				} else {
					sessSpan = el('span', null, '—');
				}
				sessTd.appendChild(sessSpan);
				tr.appendChild(sessTd);
				tbody.appendChild(tr);
			});
		}

		function renderKpis(stats) {
			kpis.textContent = '';
			[
				{ label: t('events', 'Events'), value: String(stats.count), cls: 'neutral', note: periodLabel() },
				{ label: t('avgTtfb', 'Avg TTFB'), value: fmtSeconds(stats.avg_ttfb), cls: grade(stats.avg_ttfb, GRADES.ttfb[0], GRADES.ttfb[1]), note: t('noteTtfb', 'good ≤ 0.8s · poor > 1.8s') },
				{ label: t('p75Lcp', 'P75 LCP'), value: fmtSeconds(stats.p75_lcp), cls: grade(stats.p75_lcp, GRADES.lcp[0], GRADES.lcp[1]), note: t('noteLcp', 'good ≤ 2.5s · poor > 4s') },
				{ label: t('avgServer', 'Avg Server'), value: fmtSeconds(stats.avg_server), cls: grade(stats.avg_server, GRADES.server_time[0], GRADES.server_time[1]), note: t('noteServer', 'PHP render · good ≤ 0.5s') },
				{ label: t('avgLoad', 'Avg Total Load'), value: fmtSeconds(stats.avg_load), cls: grade(stats.avg_load, GRADES.total_load[0], GRADES.total_load[1]), note: t('noteLoad', 'full page · good ≤ 3s') }
			].forEach(function (c) {
				var card = el('div', 'mdvrm-kpi mdvrm-kpi--' + c.cls);
				card.appendChild(el('div', 'mdvrm-kpi__label', c.label));
				card.appendChild(el('div', 'mdvrm-kpi__value', c.value));
				card.appendChild(el('div', 'mdvrm-kpi__note', c.note));
				kpis.appendChild(card);
			});
		}

		function periodLabel() {
			var opt = periodSel.options[periodSel.selectedIndex];
			return opt ? opt.textContent : '';
		}

		function renderPager() {
			pager.textContent = '';
			var pages = Math.max(1, Math.ceil(state.total / state.perPage));
			pager.appendChild(el('span', 'mdvrm-pager__info', state.total + ' ' + t('items', 'events') + ' · ' + state.page + '/' + pages));
			var mk = function (glyph, title, target) {
				var b = el('button', 'button button-small', glyph);
				var next = target();
				b.type = 'button';
				b.title = title;
				b.setAttribute('aria-label', title);
				b.disabled = pages <= 1 || next === state.page;
				b.addEventListener('click', function () {
					if (b.disabled) {
						return;
					}
					state.page = target();
					loadLogs();
				});
				return b;
			};
			pager.appendChild(mk('«', t('firstPage', 'First page'), function () { return 1; }));
			pager.appendChild(mk('‹', t('prevPage', 'Previous page'), function () { return Math.max(1, state.page - 1); }));
			pager.appendChild(mk('›', t('nextPage', 'Next page'), function () { return Math.min(pages, state.page + 1); }));
			pager.appendChild(mk('»', t('lastPage', 'Last page'), function () { return pages; }));
		}

		function enhanceHeaders() {
			var ths = table ? table.querySelectorAll('thead th[data-sort]') : [];
			Array.prototype.forEach.call(ths, function (th) {
				var key = th.getAttribute('data-sort');
				var active = state.orderBy === key;
				var indicator = th.querySelector('.mdvrm-sort-ind');
				if (!indicator) {
					indicator = el('span', 'mdvrm-sort-ind');
					indicator.setAttribute('aria-hidden', 'true');
					th.appendChild(indicator);
				}
				indicator.textContent = active ? (state.order === 'asc' ? '▲' : '▼') : '↕';
				th.setAttribute('aria-sort', active ? (state.order === 'asc' ? 'ascending' : 'descending') : 'none');
				if (th.dataset.mdvrmEnhanced === '1') {
					return;
				}
				th.dataset.mdvrmEnhanced = '1';

				var button = el('button', 'mdvrm-sort-button');
				button.type = 'button';
				Array.prototype.slice.call(th.childNodes).forEach(function (node) {
					if (node !== indicator) {
						button.appendChild(node);
					}
				});
				th.insertBefore(button, indicator);
				button.addEventListener('click', function () {
					if (state.orderBy === key) {
						state.order = state.order === 'desc' ? 'asc' : 'desc';
					} else {
						state.orderBy = key;
						state.order = 'desc';
					}
					state.page = 1;
					enhanceHeaders();
					loadLogs();
				});
			});
		}

		function loadLogs() {
			var id = ++seq.logs;
			var p = filters();
			p.page = state.page;
			p.per_page = state.perPage;
			api(cfg.restUrl, p).then(function (res) {
				if (id !== seq.logs) {
					return;
				}
				if (!res || !Array.isArray(res.data) || !isFinite(Number(res.total))) {
					throw new Error('Invalid logs response');
				}
				state.total = Number(res.total);
				var pages = Math.max(1, Math.ceil(state.total / state.perPage));
				if (state.page > pages) {
					state.page = pages;
					loadLogs();
					return;
				}
				renderRows(res.data);
				renderPager();
				setStatus(t('updated', 'Updated') + ' ' + new Date().toLocaleTimeString());
			}).catch(function () {
				if (id === seq.logs) {
					setStatus(t('error', 'Failed to load data.'));
				}
			});
		}

		function loadStats() {
			var id = ++seq.stats;
			api(cfg.statsUrl, filters()).then(function (stats) {
				if (id === seq.stats) {
					if (!stats || typeof stats.count === 'undefined') {
						throw new Error('Invalid stats response');
					}
					renderKpis(stats);
				}
			}).catch(function () {
				if (id === seq.stats) {
					setStatus(t('error', 'Failed to load data.'));
				}
			});
		}

		function loadAll() {
			loadLogs();
			loadStats();
		}

		enhanceHeaders();
		renderPager();

		applyBtn.addEventListener('click', function () {
			applyFilters();
			state.page = 1;
			loadAll();
		});
		clearBtn.addEventListener('click', function () {
			if (sessionInp) { sessionInp.value = ''; }
			if (urlInp) { urlInp.value = ''; }
			if (deviceSel) { deviceSel.value = ''; }
			if (netSel) { netSel.value = ''; }
			state.session = '';
			state.url = '';
			state.device = '';
			state.net = '';
			state.page = 1;
			loadAll();
		});
		[sessionInp, urlInp].forEach(function (inp) {
			if (!inp) {
				return;
			}
			inp.addEventListener('keydown', function (e) {
				if (e.key === 'Enter') {
					applyBtn.click();
				}
			});
		});
		periodSel.addEventListener('change', function () {
			state.days = periodSel.value;
			state.page = 1;
			try {
				sessionStorage.setItem('mdvrm_days', state.days);
			} catch (e) {
				/* storage unavailable */
			}
			loadAll();
		});
		perSel.addEventListener('change', function () {
			state.perPage = parseInt(perSel.value, 10) || 20;
			state.page = 1;
			loadLogs();
		});
		refreshBtn.addEventListener('click', function () {
			loadAll();
		});

		function setAuto(on) {
			auto.on = on;
			if (auto.timer) {
				clearInterval(auto.timer);
				auto.timer = null;
			}
			if (on) {
				auto.timer = setInterval(function () {
					if (!document.hidden) {
						loadAll();
					}
				}, 10000);
			}
		}
		function loadAutoPref() {
			try {
				return localStorage.getItem('mdvrm_auto') === '1';
			} catch (e) {
				return false;
			}
		}

		function saveAutoPref(on) {
			try {
				localStorage.setItem('mdvrm_auto', on ? '1' : '0');
			} catch (e) {
				/* storage unavailable */
			}
		}

		if (autoChk) {
			autoChk.checked = loadAutoPref();
			if (autoChk.checked) {
				setAuto(true);
			}
			autoChk.addEventListener('change', function () {
				setAuto(autoChk.checked);
				saveAutoPref(autoChk.checked);
			});
			document.addEventListener('visibilitychange', function () {
				if (auto.on && autoChk.checked && !document.hidden) {
					loadAll();
				}
			});
		}

		function csvCell(v) {
			var s = v === null || typeof v === 'undefined' ? '' : String(v);
			if (/^\s*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) {
				s = "'" + s;
			}
			return '"' + s.replace(/"/g, '""') + '"';
		}

		function downloadCsv(rows) {
			var head = ['event_time', 'url', 'ttfb', 'lcp', 'server_time', 'total_load', 'memory_peak', 'device', 'net', 'country', 'session_id'];
			var lines = [head.join(',')];
			rows.forEach(function (r) {
				lines.push(head.map(function (k) { return csvCell(r[k]); }).join(','));
			});
			var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
			var url = URL.createObjectURL(blob);
			var a = document.createElement('a');
			a.href = url;
			a.download = 'mudrava-rum-' + new Date().toISOString().slice(0, 10) + '.csv';
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(function () {
				URL.revokeObjectURL(url);
			}, 2000);
		}

		if (exportBtn) {
			exportBtn.addEventListener('click', function () {
				if (exportBtn.disabled) {
					return;
				}
				var exportFilters = filters();
				var rows = [];
				var page = 1;
				exportBtn.disabled = true;
				setStatus(t('loading', 'Loading…'));

				function finish() {
					exportBtn.disabled = false;
				}

				function nextPage() {
					var p = {};
					Object.keys(exportFilters).forEach(function (key) {
						p[key] = exportFilters[key];
					});
					p.page = page;
					p.per_page = 200;
					api(cfg.restUrl, p).then(function (res) {
						if (!res || !Array.isArray(res.data) || !isFinite(Number(res.total))) {
							throw new Error('Invalid export response');
						}
						var total = Number(res.total);
						rows = rows.concat(res.data);
						if (!res.data.length && rows.length < total) {
							throw new Error('Incomplete export');
						}
						if (rows.length < total && res.data.length) {
							page++;
							nextPage();
							return;
						}
						if (!rows.length) {
							setStatus(t('empty', 'No entries yet.'));
							finish();
							return;
						}
						downloadCsv(rows);
						setStatus(t('updated', 'Updated'));
						finish();
					}).catch(function () {
						setStatus(t('error', 'Failed to load data.'));
						finish();
					});
				}

				nextPage();
			});
		}

		function buildTrendChart(trend, key, label) {
			var wrap = el('div', 'mdvrm-chart');
			if (!trend || !trend.length) {
				return wrap;
			}
			var W = Math.max(240, Math.min(560, (window.innerWidth || 800) - 130));
			var H = 90;
			var keyT = 'ttfb' === key ? t('avgTtfb', 'Avg TTFB') : 'lcp' === key ? t('p75Lcp', 'P75 LCP') : t('avgLoad', 'Avg Total Load');
			var name = label || keyT;
			var s = svg('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': name });
			var title = svg('title', {});
			title.textContent = name;
			s.appendChild(title);
			var max = 0;
			trend.forEach(function (r) {
				max = Math.max(max, Number(r[key]) || 0);
			});
			if (max <= 0) {
				max = 1;
			}
			var bw = Math.max(1, Math.min(28, (W - trend.length * 2) / trend.length));
			trend.forEach(function (r, i) {
				var raw = r[key];
				var v = null == raw || '' === raw ? null : Number(raw);
				var bh = (null === v || !isFinite(v) || v <= 0) ? 2 : Math.max(2, Math.round((v / max) * (H - 22)));
				var rect = svg('rect', { x: i * (bw + 2), y: H - 12 - bh, width: bw, height: bh, fill: '#021d69', rx: 2 });
				var tt = svg('title', {});
				var pointDate = r.date || r.day || '';
				tt.textContent = pointDate + ': ' + fmtSeconds(v) + ' · ' + r.count + ' ' + t('items', 'events');
				rect.appendChild(tt);
				s.appendChild(rect);
			});
			wrap.appendChild(s);
			var legend = el('div', 'mdvrm-chart__legend');
			var firstDate = trend[0].date || trend[0].day || '';
			var lastDate = trend[trend.length - 1].date || trend[trend.length - 1].day || '';
			legend.appendChild(el('span', null, firstDate));
			legend.appendChild(el('span', null, lastDate));
			wrap.appendChild(legend);

			var table = el('table', 'screen-reader-text');
			var caption = el('caption', null, name);
			table.appendChild(caption);
			var thead = document.createElement('thead');
			var headRow = document.createElement('tr');
			[t('columnTime', 'Time'), name, t('items', 'events')].forEach(function (label) {
				var th = el('th', null, label);
				th.scope = 'col';
				headRow.appendChild(th);
			});
			thead.appendChild(headRow);
			table.appendChild(thead);
			var tbody = document.createElement('tbody');
			trend.forEach(function (r) {
				var row = document.createElement('tr');
				row.appendChild(el('td', null, r.date || r.day || ''));
				row.appendChild(el('td', null, fmtSeconds(r[key])));
				row.appendChild(el('td', null, r.count));
				tbody.appendChild(row);
			});
			table.appendChild(tbody);
			wrap.appendChild(table);
			return wrap;
		}

		function slowTable(rows, colLabel, valKey) {
			var wrap = el('div', 'mdvrm-table-shell mdvrm-modal-table');
			var tbl = document.createElement('table');
			tbl.className = 'mdvrm-table';
			var thead = document.createElement('thead');
			var hr = document.createElement('tr');
			[t('url', 'URL'), colLabel, t('views', 'Views')].forEach(function (x) {
				var th = el('th', null, x);
				th.scope = 'col';
				hr.appendChild(th);
			});
			thead.appendChild(hr);
			tbl.appendChild(thead);
			var tb = document.createElement('tbody');
			(rows || []).forEach(function (r) {
				var tr = document.createElement('tr');
				tr.appendChild(urlCell(r.url));
				tr.appendChild(el('td', null, fmtSeconds(r[valKey])));
				tr.appendChild(el('td', null, String(r.count)));
				tb.appendChild(tr);
			});
			if (!rows || !rows.length) {
				var emptyRow = document.createElement('tr');
				var emptyCell = el('td', null, t('empty', 'No entries yet.'));
				emptyCell.colSpan = 3;
				emptyRow.appendChild(emptyCell);
				tb.appendChild(emptyRow);
			}
			tbl.appendChild(tb);
			wrap.appendChild(tbl);
			return wrap;
		}

		function openReport() {
			if (document.getElementById('mdvrm-report-modal')) {
				return;
			}
			var previousFocus = document.activeElement;
			var overlay = el('div', 'mdvrm-modal-overlay');
			overlay.id = 'mdvrm-report-modal';
			var panel = el('div', 'mdvrm-modal-panel');
			panel.setAttribute('role', 'dialog');
			panel.setAttribute('aria-modal', 'true');
			panel.setAttribute('aria-label', t('reportAria', 'Performance report'));
			overlay.appendChild(panel);

			var closeBtn = el('button', 'mdvrm-modal-close', '×');
			closeBtn.type = 'button';
			closeBtn.setAttribute('aria-label', t('close', 'Close'));
			panel.appendChild(closeBtn);
			var title = el('h2', 'mdvrm-modal-title', t('reportTitle', 'Performance Report'));
			title.id = 'mdvrm-report-title';
			panel.appendChild(title);
			panel.setAttribute('aria-labelledby', title.id);
			var subtitle = el('p', 'mdvrm-modal-sub', t('loading', 'Loading…'));
			subtitle.setAttribute('aria-live', 'polite');
			panel.appendChild(subtitle);
			var body = el('div', 'mdvrm-modal-body');
			panel.appendChild(body);

			var keyHandler = function (e) {
				if (e.key === 'Escape') {
					e.preventDefault();
					close();
					return;
				}
				if (e.key !== 'Tab') {
					return;
				}
				var focusable = panel.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
				if (!focusable.length) {
					e.preventDefault();
					return;
				}
				var first = focusable[0];
				var last = focusable[focusable.length - 1];
				if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
					e.preventDefault();
					last.focus();
				} else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
					e.preventDefault();
					first.focus();
				}
			};
			function close() {
				if (!document.body.contains(overlay)) {
					return;
				}
				overlay.remove();
				document.removeEventListener('keydown', keyHandler);
				if (previousFocus && previousFocus !== document.body && typeof previousFocus.focus === 'function') {
					previousFocus.focus();
				} else if (reportBtn) {
					reportBtn.focus();
				}
			}
			closeBtn.addEventListener('click', close);
			overlay.addEventListener('click', function (e) {
				if (e.target === overlay) {
					close();
				}
			});
			document.addEventListener('keydown', keyHandler);
			document.body.appendChild(overlay);
			closeBtn.focus();

			api(cfg.statsUrl, filters()).then(function (stats) {
				if (!document.body.contains(overlay)) {
					return;
				}
				subtitle.textContent = t('basedOn', 'Based on') + ' ' + stats.count + ' ' + t('items', 'events') + ' · ' + periodLabel();

				var grid = el('div', 'mdvrm-kpis');
				[
					{ label: t('events', 'Events'), value: String(stats.count), cls: 'neutral' },
					{ label: t('avgTtfb', 'Avg TTFB'), value: fmtSeconds(stats.avg_ttfb), cls: grade(stats.avg_ttfb, GRADES.ttfb[0], GRADES.ttfb[1]) },
					{ label: t('p75Lcp', 'P75 LCP'), value: fmtSeconds(stats.p75_lcp), cls: grade(stats.p75_lcp, GRADES.lcp[0], GRADES.lcp[1]) },
					{ label: t('avgLoad', 'Avg load'), value: fmtSeconds(stats.avg_load), cls: grade(stats.avg_load, GRADES.total_load[0], GRADES.total_load[1]) }
				].forEach(function (c) {
					var card = el('div', 'mdvrm-kpi mdvrm-kpi--' + c.cls);
					card.appendChild(el('div', 'mdvrm-kpi__label', c.label));
					card.appendChild(el('div', 'mdvrm-kpi__value', c.value));
					grid.appendChild(card);
				});
				body.appendChild(grid);

				if (stats.trend && stats.trend.length) {
					var ttfbLabel = t('ttfbTrend', 'TTFB trend · daily average');
					var lcpLabel = t('lcpTrend', 'LCP trend · daily average');
					body.appendChild(el('h3', 'mdvrm-modal-h3', ttfbLabel));
					body.appendChild(buildTrendChart(stats.trend, 'avg_ttfb', ttfbLabel));
					body.appendChild(el('h3', 'mdvrm-modal-h3', lcpLabel));
					body.appendChild(buildTrendChart(stats.trend, 'avg_lcp', lcpLabel));
				}

				body.appendChild(el('h3', 'mdvrm-modal-h3', t('slowestLcp', 'Slowest pages by LCP')));
				body.appendChild(slowTable(stats.slowest_lcp, t('avgLcp', 'Avg LCP'), 'avg_lcp'));
				body.appendChild(el('h3', 'mdvrm-modal-h3', t('heaviestSrv', 'Heaviest by server time')));
				body.appendChild(slowTable(stats.slowest_srv, t('avgSrv', 'Avg server'), 'avg_srv'));

				if ((stats.devices || []).length) {
					body.appendChild(el('h3', 'mdvrm-modal-h3', t('devices', 'Devices')));
					var devWrap = el('p', 'mdvrm-modal-devices');
					stats.devices.forEach(function (d) {
						var b = el('span', 'mdvrm-pill', (d.device ? d.device : UNKNOWN) + ' · ' + d.count);
						b.style.marginRight = '8px';
						devWrap.appendChild(b);
					});
					body.appendChild(devWrap);
				}

				var sendBtn = el('button', 'button button-primary', t('sendReport', 'Send Report to Email'));
				sendBtn.type = 'button';
				sendBtn.style.marginTop = '12px';
				body.appendChild(sendBtn);
				sendBtn.addEventListener('click', function () {
					if (!window.confirm(t('confirmSend', 'Send the current report to the configured email now?'))) {
						return;
					}
					sendBtn.disabled = true;
					sendBtn.textContent = t('loading', 'Loading…');
					fetch(cfg.sendReportUrl, {
						method: 'POST',
						credentials: 'same-origin',
						headers: { 'X-WP-Nonce': cfg.nonce }
					}).then(function (r) {
						return r.json().then(function (j) {
							return { ok: r.ok, j: j };
						});
					}).then(function (res) {
						sendBtn.disabled = false;
						sendBtn.textContent = res.ok && res.j && res.j.status === 'sent'
							? t('sentOk', 'Email sent successfully.')
							: ( res.j && res.j.message ? res.j.message : t('sentFail', 'Could not send email.') );
					}).catch(function () {
						sendBtn.disabled = false;
						sendBtn.textContent = t('sentFail', 'Could not send email.');
					});
				});
			}).catch(function () {
				if (document.body.contains(overlay)) {
					subtitle.textContent = t('error', 'Failed to load data.');
				}
			});
		}

		if (reportBtn) {
			reportBtn.addEventListener('click', openReport);
		}

		loadAll();
	}

	function init() {
		addTestEmail();
		if (cfg.live) {
			initLive();
		}
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
