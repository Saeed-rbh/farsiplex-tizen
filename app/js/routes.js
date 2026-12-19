/* Public catalog route resilience: bundled defaults, optional background config, and same-origin nav discovery. */
(function () {
  'use strict';

  var CONFIG_URL = 'https://raw.githubusercontent.com/Saeed-rbh/farsiplex-tizen/main/config/routes.json';
  var STORAGE_KEY = 'farsiplex.routes.v1';
  var DEFAULT_ORIGIN = 'https://farsiplex.com';
  var CONFIG_TIMEOUT = 2500;
  var DISCOVER_TIMEOUT = 8000;
  var MAX_PER_GROUP = 5;
  var MAX_CONFIG_BYTES = 16384;
  var MAX_HTML_BYTES = 2097152;
  var MAX_NAV_LINKS = 200;
  var MAX_PATH_LENGTH = 128;

  var BUNDLED_ROUTES = {
    'https://farsiplex.com': {
      discover: ['/front/', '/explore/'],
      movies: ['/movie/'],
      series: ['/tvshow/']
    },
    'https://farsiland.com': {
      movies: ['/iran-movie-2025/'],
      series: ['/series-26/']
    }
  };

  var ALLOWED_ORIGINS = ['https://farsiplex.com', 'https://farsiland.com'];
  var ALLOWED_GROUPS = {
    'https://farsiplex.com': ['discover', 'movies', 'series'],
    'https://farsiland.com': ['movies', 'series']
  };

  var NAV_SELECTOR = [
    'header a[href]',
    'nav a[href]',
    '[role="navigation"] a[href]',
    '[class*="menu"] a[href]',
    '[id*="menu"] a[href]',
    '[class*="nav"] a[href]',
    '[id*="nav"] a[href]'
  ].join(', ');

  var PATH_SEGMENT_RE = /^\/[a-z0-9][a-z0-9_-]{0,63}(?:\/[a-z0-9][a-z0-9_-]{0,63}){0,2}\/?$/i;
  var PAGINATION_PATH_RE = /(?:^|\/)page\/\d+(?:\/|$)/i;
  var CONTROL_OR_BS_RE = /[\x00-\x1f\x7f\\]/;
  var DISALLOWED_SCHEME_RE = /^\s*(?:javascript|data|vbscript|file|blob|mailto|tel):/i;

  var LABEL_MATCHERS = {
    discover: /^(?:home|discover|go to homepage)$/i,
    movies: /^movies?$/i,
    series: /^(?:tv[\s-]*shows?|tv[\s-]*series|series)$/i
  };

  var storedRoutes = null;
  var verifiedRoutes = Object.create(null);
  var discoveryState = Object.create(null);
  var configRequest = null, configPending = false, refreshScheduled = false;

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function isAllowedOrigin(origin) {
    return ALLOWED_ORIGINS.indexOf(origin) >= 0;
  }

  function canonicalPath(pathname) {
    if (!pathname || pathname === '/') return '/';
    return pathname.replace(/\/?$/, '/');
  }

  function isSafeLogicalPath(pathname) {
    if (typeof pathname !== 'string' || !pathname || pathname === '/') return false;
    if (pathname.length > MAX_PATH_LENGTH) return false;
    if (PAGINATION_PATH_RE.test(pathname)) return false;
    return PATH_SEGMENT_RE.test(pathname);
  }

  function validateRouteCandidate(raw, origin, requireRelative) {
    if (typeof raw !== 'string' || !isAllowedOrigin(origin)) return null;
    var trimmed = raw.trim();
    if (!trimmed || trimmed.length > 256) return null;
    if (CONTROL_OR_BS_RE.test(trimmed)) return null;
    if (trimmed.indexOf('?') >= 0 || trimmed.indexOf('#') >= 0 || trimmed.indexOf('@') >= 0) return null;
    if (/(?:^|\/)\.\.(?:\/|$)/.test(trimmed)) return null;
    if (DISALLOWED_SCHEME_RE.test(trimmed)) return null;
    if (requireRelative && (trimmed.charAt(0) !== '/' || trimmed.charAt(1) === '/')) return null;

    var parsed;
    try {
      parsed = new URL(trimmed, origin);
    } catch (_) {
      return null;
    }

    if (parsed.protocol !== 'https:') return null;
    if (parsed.origin !== origin) return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.search || parsed.hash) return null;

    var path = canonicalPath(parsed.pathname);
    if (!isSafeLogicalPath(path)) return null;
    return path;
  }

  function sanitizeConfig(data) {
    if (!isPlainObject(data) || data.version !== 1 || !isPlainObject(data.routes)) return null;
    var cleanRoutes = {};
    var totalValid = 0;

    for (var i = 0; i < ALLOWED_ORIGINS.length; i++) {
      var origin = ALLOWED_ORIGINS[i];
      if (!hasOwn(data.routes, origin) || !isPlainObject(data.routes[origin])) continue;
      var srcOrigin = data.routes[origin];
      var groups = ALLOWED_GROUPS[origin];
      var cleanOrigin = {};
      var originCount = 0;

      for (var j = 0; j < groups.length; j++) {
        var group = groups[j];
        if (!hasOwn(srcOrigin, group) || !Array.isArray(srcOrigin[group])) continue;
        var list = srcOrigin[group];
        var out = [];
        var seen = Object.create(null);

        for (var k = 0; k < list.length && out.length < MAX_PER_GROUP; k++) {
          var path = validateRouteCandidate(list[k], origin, true);
          if (path && !seen[path]) {
            seen[path] = true;
            out.push(path);
          }
        }

        if (out.length) {
          cleanOrigin[group] = out;
          originCount += out.length;
        }
      }

      if (originCount > 0) {
        cleanRoutes[origin] = cleanOrigin;
        totalValid += originCount;
      }
    }

    if (!totalValid) return null;
    return { version: 1, routes: cleanRoutes };
  }

  function parseConfigText(raw) {
    if (typeof raw !== 'string' || !raw || raw.length > MAX_CONFIG_BYTES) return null;
    var parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      return null;
    }
    return sanitizeConfig(parsed);
  }

  function loadStoredConfig() {
    var raw = null;
    try {
      raw = window.localStorage ? window.localStorage.getItem(STORAGE_KEY) : null;
    } catch (_) {
      return null;
    }
    var valid = parseConfigText(raw);
    return valid ? valid.routes : null;
  }

  function saveStoredConfig(config) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      }
    } catch (_) {}
  }

  function triggerBackgroundConfigFetch() {
    if (configRequest) return configRequest;
    configPending = true;
    configRequest = new Promise(function (resolve) {
      function done() { configPending = false; resolve(); }
      try {
        var x = new XMLHttpRequest();
        x.open('GET', CONFIG_URL, true);
        x.timeout = CONFIG_TIMEOUT;
        x.onload = function () {
          if (x.status >= 200 && x.status < 300 && (!x.responseURL || x.responseURL === CONFIG_URL)) {
            var valid = parseConfigText(x.responseText);
            if (valid) {
              storedRoutes = valid.routes;
              saveStoredConfig(valid);
            }
          }
          done();
        };
        x.onerror = x.ontimeout = x.onabort = done;
        x.send(null);
      } catch (_) { done(); }
    });
    return configRequest;
  }

  function parseInputUrl(input, fallbackOrigin) {
    if (typeof input !== 'string') return null;
    var trimmed = input.trim();
    if (!trimmed || trimmed.length > 2048) return null;
    if (CONTROL_OR_BS_RE.test(trimmed)) return null;
    if (DISALLOWED_SCHEME_RE.test(trimmed)) return null;
    if (trimmed.indexOf('#') >= 0) return null;

    var parsed;
    try {
      if (trimmed.charAt(0) === '/' && trimmed.charAt(1) !== '/') {
        parsed = new URL(trimmed, fallbackOrigin || DEFAULT_ORIGIN);
      } else {
        parsed = new URL(trimmed);
      }
    } catch (_) {
      return null;
    }

    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.hash) return null;
    if (!isAllowedOrigin(parsed.origin)) return null;
    return parsed;
  }

  function isPaginationOrSearch(parsed) {
    if (PAGINATION_PATH_RE.test(parsed.pathname)) return true;
    try {
      if (parsed.searchParams.has('page') || parsed.searchParams.has('paged') || parsed.searchParams.has('s')) {
        return true;
      }
    } catch (_) {
      if (/(?:^|[?&])(?:page|paged|s)=/i.test(parsed.search || '')) return true;
    }
    return false;
  }

  function getGroupPaths(source, origin, group) {
    if (!source || !hasOwn(source, origin) || !source[origin]) return [];
    var list = source[origin][group];
    return Array.isArray(list) ? list : [];
  }

  function getVerifiedPath(origin, group) {
    return verifiedRoutes[origin] && verifiedRoutes[origin][group] ? verifiedRoutes[origin][group] : null;
  }

  function matchLogicalGroup(parsed) {
    if (isPaginationOrSearch(parsed)) return null;
    var origin = parsed.origin;
    var path = canonicalPath(parsed.pathname);
    if (!isSafeLogicalPath(path)) return null;

    var groups = ALLOWED_GROUPS[origin];
    for (var i = 0; i < groups.length; i++) {
      var group = groups[i];
      if (getVerifiedPath(origin, group) === path) return group;
      if (getGroupPaths(storedRoutes, origin, group).indexOf(path) >= 0) return group;
      if (getGroupPaths(BUNDLED_ROUTES, origin, group).indexOf(path) >= 0) return group;
    }
    return null;
  }

  function knownPathsForGroup(origin, group, originalPath) {
    var out = [];
    var seen = Object.create(null);

    function add(path) {
      if (!path || seen[path] || out.length >= MAX_PER_GROUP) return;
      if (!isSafeLogicalPath(path)) return;
      seen[path] = true;
      out.push(path);
    }

    add(getVerifiedPath(origin, group));

    var stored = getGroupPaths(storedRoutes, origin, group);
    for (var i = 0; i < stored.length; i++) add(stored[i]);

    var bundled = getGroupPaths(BUNDLED_ROUTES, origin, group);
    for (var j = 0; j < bundled.length; j++) add(bundled[j]);

    add(originalPath);
    return out;
  }

  function formatCandidates(origin, paths, search) {
    var query = search || '';
    var out = [];
    for (var i = 0; i < paths.length; i++) {
      out.push(origin + paths[i] + query);
    }
    return out;
  }

  function emptyOriginGroups(origin) {
    var map = Object.create(null);
    var groups = ALLOWED_GROUPS[origin] || [];
    for (var i = 0; i < groups.length; i++) {
      map[groups[i]] = [];
    }
    return map;
  }

  function normalizeLabel(node) {
    var raw = (node && node.textContent ? node.textContent : '').replace(/\s+/g, ' ').trim();
    if (!raw && node && node.getAttribute) {
      raw = (node.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    }
    return raw;
  }

  function matchLabelGroup(label, origin) {
    if (!label || label.length > 40) return null;
    var groups = ALLOWED_GROUPS[origin] || [];
    for (var i = 0; i < groups.length; i++) {
      var group = groups[i];
      if (LABEL_MATCHERS[group] && LABEL_MATCHERS[group].test(label)) {
        return group;
      }
    }
    return null;
  }

  function parseNavRoutes(html, origin, responseUrl) {
    var result = emptyOriginGroups(origin);
    if (typeof html !== 'string' || !html || html.length > MAX_HTML_BYTES) return result;

    if (responseUrl) {
      try {
        var finalUrl = new URL(responseUrl);
        if (finalUrl.protocol !== 'https:' || finalUrl.origin !== origin) return result;
      } catch (_) {
        return result;
      }
    }

    var doc;
    try {
      doc = new DOMParser().parseFromString(html, 'text/html');
    } catch (_) {
      return result;
    }

    if (!doc || !doc.querySelectorAll) return result;
    var links = doc.querySelectorAll(NAV_SELECTOR + ', a.search-btn[href]');
    var seenByGroup = Object.create(null);
    var count = Math.min(links.length, MAX_NAV_LINKS);

    for (var i = 0; i < count; i++) {
      var anchor = links[i];
      if (anchor.closest && anchor.closest('footer')) continue;
      var label = normalizeLabel(anchor);
      // The provider's landing page uses an explicit button outside the nav.
      if (!anchor.matches(NAV_SELECTOR) && !/^go to homepage$/i.test(label)) continue;
      var group = matchLabelGroup(label, origin);
      if (!group) continue;
      if (result[group].length >= MAX_PER_GROUP) continue;

      var path = validateRouteCandidate(anchor.getAttribute('href'), origin, false);
      if (!path) continue;

      if (!seenByGroup[group]) seenByGroup[group] = Object.create(null);
      if (seenByGroup[group][path]) continue;
      seenByGroup[group][path] = true;
      result[group].push(path);
    }

    return result;
  }

  function discoverOrigin(origin) {
    if (discoveryState[origin]) return discoveryState[origin];
    discoveryState[origin] = new Promise(function (resolve) {
      try {
        var x = new XMLHttpRequest();
        x.open('GET', origin + '/', true);
        x.timeout = DISCOVER_TIMEOUT;
        x.onload = function () {
          if (x.status >= 200 && x.status < 300) {
            resolve(parseNavRoutes(x.responseText, origin, x.responseURL || ''));
          } else {
            resolve(emptyOriginGroups(origin));
          }
        };
        x.onerror = function () { resolve(emptyOriginGroups(origin)); };
        x.ontimeout = function () { resolve(emptyOriginGroups(origin)); };
        x.send(null);
      } catch (_) {
        resolve(emptyOriginGroups(origin));
      }
    });
    return discoveryState[origin];
  }

  storedRoutes = loadStoredConfig();

  var api = {
    CONFIG_URL: CONFIG_URL,
    STORAGE_KEY: STORAGE_KEY,

    candidates: function (url) {
      if (!refreshScheduled) triggerBackgroundConfigFetch();
      var parsed = parseInputUrl(url, DEFAULT_ORIGIN);
      if (!parsed) return Promise.resolve([]);

      var group = matchLogicalGroup(parsed);
      if (!group) return Promise.resolve([parsed.href]);

      var paths = knownPathsForGroup(parsed.origin, group, canonicalPath(parsed.pathname));
      return Promise.resolve(formatCandidates(parsed.origin, paths, parsed.search));
    },

    // Only a failed foreground request waits for configuration. Re-read the
    // candidates once, including defaults displaced by a full stored list.
    fallback: function (url) {
      var parsed = parseInputUrl(url, DEFAULT_ORIGIN);
      var group = parsed && matchLogicalGroup(parsed);
      if (!group) return Promise.resolve([]);
      return triggerBackgroundConfigFetch().then(function () {
        var paths = knownPathsForGroup(parsed.origin, group, canonicalPath(parsed.pathname));
        var defaults = getGroupPaths(BUNDLED_ROUTES, parsed.origin, group);
        return formatCandidates(parsed.origin, paths.concat(defaults), parsed.search);
      });
    },

    discover: function (url) {
      var parsed = parseInputUrl(url, DEFAULT_ORIGIN);
      if (!parsed) return Promise.resolve([]);

      var group = matchLogicalGroup(parsed);
      if (!group) return Promise.resolve([]);

      var origin = parsed.origin;
      var origPath = canonicalPath(parsed.pathname);
      var query = parsed.search;

      return discoverOrigin(origin).then(function (discovered) {
        var found = discovered && Array.isArray(discovered[group]) ? discovered[group] : [];
        if (!found.length) return [];

        var known = knownPathsForGroup(origin, group, origPath);
        var knownMap = Object.create(null);
        for (var i = 0; i < known.length; i++) knownMap[known[i]] = true;

        var extra = [];
        for (var j = 0; j < found.length && extra.length < MAX_PER_GROUP; j++) {
          if (!knownMap[found[j]]) {
            knownMap[found[j]] = true;
            extra.push(found[j]);
          }
        }
        return formatCandidates(origin, extra, query);
      });
    },

    reportSuccess: function (original, successful) {
      var origParsed = parseInputUrl(original, DEFAULT_ORIGIN);
      if (!origParsed) return false;

      var group = matchLogicalGroup(origParsed);
      if (!group) return false;

      var okParsed = parseInputUrl(successful, origParsed.origin);
      if (!okParsed || okParsed.origin !== origParsed.origin) return false;
      if (isPaginationOrSearch(okParsed)) return false;

      var path = canonicalPath(okParsed.pathname);
      if (!isSafeLogicalPath(path)) return false;

      if (!verifiedRoutes[origParsed.origin]) {
        verifiedRoutes[origParsed.origin] = Object.create(null);
      }
      verifiedRoutes[origParsed.origin][group] = path;
      return true;
    },

    refresh: function () {
      discoveryState = Object.create(null);
      if (configRequest && !configPending && !refreshScheduled) {
        // Give the previously verified route the first network slot on Refresh.
        configRequest = null;
        refreshScheduled = true;
        setTimeout(function () {
          refreshScheduled = false;
          triggerBackgroundConfigFetch();
        }, 0);
      }
    }
  };

  window.FPRoutes = api;
})();
