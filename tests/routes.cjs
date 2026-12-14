const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');
const fs = require('fs');

const root = path.resolve(__dirname, '..');
const routesScript = fs.readFileSync(path.join(root, 'app/js/routes.js'), 'utf8');

async function loadTestPage(page) {
  await page.goto('http://tv.test/', { waitUntil: 'domcontentloaded' });
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--no-sandbox']
  });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const pageErrors = [];
    const unexpectedNetwork = [];

    page.on('pageerror', err => pageErrors.push(err.message));

    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'tv.test') {
        if (url.pathname === '/') {
          return route.fulfill({
            status: 200,
            contentType: 'text/html',
            body: '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'
          });
        }
        return route.fulfill({ status: 404, body: '' });
      }
      unexpectedNetwork.push(url.href);
      return route.abort('blockedbyclient');
    });

    // 1. Startup non-blocking, remote timeout=2500 & outage, bundled defaults, query preservation
    await loadTestPage(page);
    await page.evaluate(() => {
      localStorage.clear();
      window.__xhrLog = [];
      window.__pendingConfig = null;
      window.XMLHttpRequest = function MockXHR() {
        this.timeout = 0;
        this.status = 0;
        this.responseText = '';
        this.responseURL = '';
        this.open = (method, url) => { this._method = method; this._url = url; };
        this.send = () => {
          window.__xhrLog.push({ method: this._method, url: this._url, timeout: this.timeout });
          window.__pendingConfig = this;
        };
      };
    });
    await page.addScriptTag({ content: routesScript });

    const startup = await page.evaluate(async () => {
      const t0 = Date.now();
      const discover = await FPRoutes.candidates('https://farsiplex.com/explore/');
      const elapsed = Date.now() - t0;
      const relative = await FPRoutes.candidates('/explore/');
      const moviesWithQuery = await FPRoutes.candidates('https://farsiplex.com/movie/?orderby=date&order=DESC');
      const seriesWithQuery = await FPRoutes.candidates('https://farsiplex.com/tvshow/?orderby=modified&order=DESC');
      const flMovies = await FPRoutes.candidates('https://farsiland.com/iran-movie-2025/');
      const flSeries = await FPRoutes.candidates('https://farsiland.com/series-26/');
      const pendingBeforeTimeout = !!window.__pendingConfig;
      const xhrBefore = window.__xhrLog.slice();

      // Simulate remote config timeout (outage)
      if (window.__pendingConfig && window.__pendingConfig.ontimeout) {
        window.__pendingConfig.ontimeout();
      }
      const storedAfterOutage = localStorage.getItem(FPRoutes.STORAGE_KEY);
      const afterOutage = await FPRoutes.candidates('https://farsiplex.com/explore/');

      return {
        discover,
        elapsed,
        relative,
        moviesWithQuery,
        seriesWithQuery,
        flMovies,
        flSeries,
        pendingBeforeTimeout,
        xhrBefore,
        storedAfterOutage,
        afterOutage
      };
    });

    assert.deepEqual(startup.discover, [
      'https://farsiplex.com/front/',
      'https://farsiplex.com/explore/'
    ]);
    assert(startup.elapsed < 500, 'candidates() must not block waiting for remote config');
    assert.deepEqual(startup.relative, startup.discover);
    assert.deepEqual(startup.moviesWithQuery, ['https://farsiplex.com/movie/?orderby=date&order=DESC']);
    assert.deepEqual(startup.seriesWithQuery, ['https://farsiplex.com/tvshow/?orderby=modified&order=DESC']);
    assert.deepEqual(startup.flMovies, ['https://farsiland.com/iran-movie-2025/']);
    assert.deepEqual(startup.flSeries, ['https://farsiland.com/series-26/']);
    assert.equal(startup.pendingBeforeTimeout, true);
    assert.equal(startup.xhrBefore.length, 1);
    assert.equal(startup.xhrBefore[0].url, 'https://raw.githubusercontent.com/Saeed-rbh/farsiplex-tizen/main/config/routes.json');
    assert.equal(startup.xhrBefore[0].timeout, 2500);
    assert.equal(startup.storedAfterOutage, null);
    assert.deepEqual(startup.afterOutage, startup.discover);

    // 2. Invalid configs ignored (bad JSON, wrong version, evil URLs/origins)
    const invalidPayloads = [
      '{not-json',
      JSON.stringify({ version: 2, routes: { 'https://farsiplex.com': { movies: ['/v2/'] } } }),
      JSON.stringify({ version: 1, routes: 'invalid' }),
      JSON.stringify({ version: 1, routes: { 'https://evil.com': { movies: ['/phish/'] } } }),
      JSON.stringify({
        version: 1,
        routes: {
          'https://farsiplex.com': {
            movies: [
              'javascript:alert(1)',
              'https://evil.com/movies/',
              '//evil.com/movies/',
              'http://farsiplex.com/movies/',
              'https://user:pass@farsiplex.com/movies/',
              '/movies/?q=1',
              '/movies/#frag',
              '/movies/page/2/',
              '/'
            ]
          }
        }
      })
    ];

    for (const payload of invalidPayloads) {
      await loadTestPage(page);
      await page.evaluate(body => {
        localStorage.clear();
        window.XMLHttpRequest = function MockXHR() {
          this.open = (m, u) => { this._url = u; };
          this.send = () => {
            this.status = 200;
            this.responseText = body;
            this.responseURL = this._url;
            setTimeout(() => this.onload && this.onload(), 0);
          };
        };
      }, payload);
      await page.addScriptTag({ content: routesScript });
      const check = await page.evaluate(async () => {
        const before = await FPRoutes.candidates('https://farsiplex.com/movie/');
        await new Promise(r => setTimeout(r, 20));
        const after = await FPRoutes.candidates('https://farsiplex.com/movie/');
        return { before, after, stored: localStorage.getItem(FPRoutes.STORAGE_KEY) };
      });
      assert.deepEqual(check.before, ['https://farsiplex.com/movie/']);
      assert.deepEqual(check.after, ['https://farsiplex.com/movie/']);
      assert.equal(check.stored, null, 'invalid config must not persist to localStorage');
    }

    // 3. Valid remote config persists bounded schema (max 5, strips evil) and survives outage on reload
    await loadTestPage(page);
    await page.evaluate(() => {
      localStorage.clear();
      const mixedValidConfig = {
        version: 1,
        routes: {
          'https://evil.com': { movies: ['/evil/'] },
          'https://farsiplex.com': {
            discover: ['/home-2026/', '/front/', '/explore/'],
            movies: [
              'javascript:alert(1)',
              'https://evil.com/m/',
              '/m1/',
              '/m2/',
              '/m3/?bad=1',
              '/m3/#hash',
              '/m3/',
              '/m4/',
              '/m5/',
              '/m6/',
              '/m7/'
            ],
            series: ['/shows-2026/', '/tvshow/'],
            unknownGroup: ['/ignored/']
          },
          'https://farsiland.com': {
            movies: ['/iran-movie-2026/', '/iran-movie-2025/'],
            series: ['/series-27/', '/series-26/']
          }
        }
      };
      window.XMLHttpRequest = function MockXHR() {
        this.open = (m, u) => { this._url = u; };
        this.send = () => {
          this.status = 200;
          this.responseText = JSON.stringify(mixedValidConfig);
          this.responseURL = this._url;
          setTimeout(() => this.onload && this.onload(), 0);
        };
      };
    });
    await page.addScriptTag({ content: routesScript });

    const updated = await page.evaluate(async () => {
      await FPRoutes.candidates('https://farsiplex.com/explore/');
      await new Promise(r => setTimeout(r, 25));
      const storedRaw = localStorage.getItem(FPRoutes.STORAGE_KEY);
      const movies = await FPRoutes.candidates('https://farsiplex.com/movie/?orderby=date&order=DESC');
      const flMovies = await FPRoutes.candidates('https://farsiland.com/iran-movie-2025/');
      return { stored: JSON.parse(storedRaw), movies, flMovies };
    });

    assert.equal(updated.stored.version, 1);
    assert.equal(updated.stored.routes['https://evil.com'], undefined);
    assert.equal(updated.stored.routes['https://farsiplex.com'].unknownGroup, undefined);
    assert.deepEqual(updated.stored.routes['https://farsiplex.com'].movies, ['/m1/', '/m2/', '/m3/', '/m4/', '/m5/']);
    assert.equal(updated.movies.length, 5, 'candidates capped at max 5 per group');
    assert.deepEqual(updated.movies, [
      'https://farsiplex.com/m1/?orderby=date&order=DESC',
      'https://farsiplex.com/m2/?orderby=date&order=DESC',
      'https://farsiplex.com/m3/?orderby=date&order=DESC',
      'https://farsiplex.com/m4/?orderby=date&order=DESC',
      'https://farsiplex.com/m5/?orderby=date&order=DESC'
    ]);
    assert.deepEqual(updated.flMovies, [
      'https://farsiland.com/iran-movie-2026/',
      'https://farsiland.com/iran-movie-2025/'
    ]);

    // Reload with remote config outage (503) -> persisted localStorage config is loaded and preserved
    await loadTestPage(page);
    await page.evaluate(() => {
      window.XMLHttpRequest = function MockXHR() {
        this.open = (m, u) => { this._url = u; };
        this.send = () => {
          this.status = 503;
          this.responseText = 'Service Unavailable';
          this.responseURL = this._url;
          setTimeout(() => this.onload && this.onload(), 0);
        };
      };
    });
    await page.addScriptTag({ content: routesScript });

    const persisted = await page.evaluate(async () => {
      const flMovies = await FPRoutes.candidates('https://farsiland.com/iran-movie-2025/');
      const fpDiscover = await FPRoutes.candidates('https://farsiplex.com/explore/');
      await new Promise(r => setTimeout(r, 25));
      FPRoutes.refresh();
      const flMoviesAfterRefresh = await FPRoutes.candidates('https://farsiland.com/iran-movie-2025/');
      const stillStored = !!localStorage.getItem(FPRoutes.STORAGE_KEY);
      return { flMovies, fpDiscover, flMoviesAfterRefresh, stillStored };
    });

    assert.deepEqual(persisted.flMovies, [
      'https://farsiland.com/iran-movie-2026/',
      'https://farsiland.com/iran-movie-2025/'
    ]);
    assert.deepEqual(persisted.flMoviesAfterRefresh, persisted.flMovies, 'refresh() must not clear persisted/cached routes');
    assert.deepEqual(persisted.fpDiscover, [
      'https://farsiplex.com/home-2026/',
      'https://farsiplex.com/front/',
      'https://farsiplex.com/explore/'
    ]);
    assert.equal(persisted.stillStored, true);

    // Corrupt localStorage ignored safely without throwing
    await loadTestPage(page);
    await page.evaluate(() => {
      localStorage.setItem('farsiplex.routes.v1', '{"version":1,"routes":{"https://farsiplex.com":{"movies":["javascript:alert(1)"]}}}');
      window.XMLHttpRequest = function MockXHR() {
        this.open = () => {};
        this.send = () => { setTimeout(() => this.onerror && this.onerror(), 0); };
      };
    });
    await page.addScriptTag({ content: routesScript });
    const corruptFallback = await page.evaluate(() => FPRoutes.candidates('https://farsiplex.com/movie/'));
    assert.deepEqual(corruptFallback, ['https://farsiplex.com/movie/']);

    // 4. Root nav discovery: accepts valid English labels, rejects evil/root/query/frag/external/pagination/body/footer, no code execution
    await loadTestPage(page);
    await page.evaluate(() => {
      localStorage.clear();
      window.__xssExecuted = false;
      window.__rootCalls = [];
      window.__rootMode = 'v1';

      const rootHtmlV1 = [
        '<!doctype html><html><head><base href="https://evil.com/">',
        '<script>window.__xssExecuted = true;</script>',
        '</head><body>',
        '<img src="x" onerror="window.__xssExecuted = true">',
        '<header><nav>',
        '<a href="/">Home</a>',
        '<a href="https://farsiplex.com/">Home</a>',
        '<a href="https://farsiplex.com/new-front/">Home</a>',
        '<a href="https://evil.com/evil-movies/">Movies</a>',
        '<a href="//evil.com/proto-movies/">Movies</a>',
        '<a href="https://farsiland.com/iran-movie-2026/">Movies</a>',
        '<a href="http://farsiplex.com/http-movies/">Movies</a>',
        '<a href="https://user:pass@farsiplex.com/cred-movies/">Movies</a>',
        '<a href="/query-movies/?a=1">Movies</a>',
        '<a href="/frag-movies/#sec">Movies</a>',
        '<a href="javascript:window.__xssExecuted=true">Movies</a>',
        '<a href="data:text/html,<script>window.__xssExecuted=true</script>">Movies</a>',
        '<a href="/paged-movies/page/2/">Movies</a>',
        '<a href="/../escape-movies/">Movies</a>',
        '<a href="/movie/">Movies</a>',
        '<a href="/movies-2026/">Movies</a>',
        '<a href="https://farsiplex.com/films-2026/">Movies</a>',
        '<a href="/m-3/">Movies</a>',
        '<a href="/m-4/">Movies</a>',
        '<a href="/m-5/">Movies</a>',
        '<a href="/m-6/">Movies</a>',
        '<a href="/shows-2026/">TV Shows</a>',
        '</nav></header>',
        '<main><a href="/body-movies/">Movies</a></main>',
        '<footer><nav><a href="/footer-movies/">Movies</a></nav></footer>',
        '</body></html>'
      ].join('');

      const rootHtmlV2 = '<header><nav><a href="/movies-v2/">Movies</a></nav></header>';

      window.XMLHttpRequest = function MockXHR() {
        this.open = (m, u) => { this._url = u; };
        this.send = () => {
          if (this._url === FPRoutes.CONFIG_URL) {
            setTimeout(() => this.onerror && this.onerror(), 0);
            return;
          }
          window.__rootCalls.push(this._url);
          this.status = 200;
          if (window.__rootMode === 'redirect-evil') {
            this.responseURL = 'https://evil.com/';
            this.responseText = '<header><nav><a href="/hijacked/">Movies</a></nav></header>';
          } else {
            this.responseURL = this._url;
            this.responseText = window.__rootMode === 'v2' ? rootHtmlV2 : rootHtmlV1;
          }
          setTimeout(() => this.onload && this.onload(), 0);
        };
      };
    });
    await page.addScriptTag({ content: routesScript });

    const navResult = await page.evaluate(async () => {
      // Ensure candidates() does NOT trigger root GET
      const initial = await FPRoutes.candidates('https://farsiplex.com/movie/?orderby=date&order=DESC');
      const rootCallsBeforeDiscover = window.__rootCalls.length;

      const discoveredMovies = await FPRoutes.discover('https://farsiplex.com/movie/?orderby=date&order=DESC');
      const discoveredDiscover = await FPRoutes.discover('https://farsiplex.com/explore/');
      const discoveredSeries = await FPRoutes.discover('https://farsiplex.com/tvshow/');
      // Second call before refresh must not re-fetch root
      await FPRoutes.discover('https://farsiplex.com/movie/');
      const rootCallsAfterDiscover = window.__rootCalls.slice();

      // Report success remembers verified path per session
      const badReportEvil = FPRoutes.reportSuccess('https://farsiplex.com/movie/', 'https://evil.com/phish/');
      const badReportCross = FPRoutes.reportSuccess('https://farsiplex.com/movie/', 'https://farsiland.com/iran-movie-2025/');
      const badReportRoot = FPRoutes.reportSuccess('https://farsiplex.com/movie/', 'https://farsiplex.com/');
      const badReportPaged = FPRoutes.reportSuccess('https://farsiplex.com/movie/page/2/', 'https://farsiplex.com/movies-2026/');
      const goodReport = FPRoutes.reportSuccess(
        'https://farsiplex.com/movie/?orderby=date&order=DESC',
        'https://farsiplex.com/movies-2026/?orderby=date&order=DESC'
      );
      const afterReport = await FPRoutes.candidates('https://farsiplex.com/movie/?orderby=date&order=DESC');

      // Persist a valid config into localStorage to verify refresh() keeps cache while resetting discovery attempts
      localStorage.setItem(FPRoutes.STORAGE_KEY, JSON.stringify({
        version: 1,
        routes: { 'https://farsiland.com': { movies: ['/iran-movie-2026/'] } }
      }));

      // refresh() resets discovery attempts, NOT verified cache or localStorage
      window.__rootMode = 'v2';
      FPRoutes.refresh();
      const afterRefreshCandidates = await FPRoutes.candidates('https://farsiplex.com/movie/?orderby=date&order=DESC');
      const afterRefreshDiscover = await FPRoutes.discover('https://farsiplex.com/movie/');
      const rootCallsAfterRefresh = window.__rootCalls.slice();
      const cacheStillIntact = !!localStorage.getItem(FPRoutes.STORAGE_KEY);

      // Cross-origin redirect on root GET rejected
      window.__rootMode = 'redirect-evil';
      FPRoutes.refresh();
      const redirectDiscover = await FPRoutes.discover('https://farsiplex.com/movie/');

      return {
        initial,
        rootCallsBeforeDiscover,
        discoveredMovies,
        discoveredDiscover,
        discoveredSeries,
        rootCallsAfterDiscover,
        xssExecuted: window.__xssExecuted,
        badReportEvil,
        badReportCross,
        badReportRoot,
        badReportPaged,
        goodReport,
        afterReport,
        afterRefreshCandidates,
        afterRefreshDiscover,
        rootCallsAfterRefresh,
        cacheStillIntact,
        redirectDiscover
      };
    });

    assert.deepEqual(navResult.initial, ['https://farsiplex.com/movie/?orderby=date&order=DESC']);
    assert.equal(navResult.rootCallsBeforeDiscover, 0, 'candidates() must not trigger root discovery');
    assert.equal(navResult.xssExecuted, false, 'root HTML must never execute scripts or handlers');
    // Note: /movie/ was already known so it is excluded from additional discovered candidates;
    // max 5 valid paths were parsed from nav (/movie/, /movies-2026/, /films-2026/, /m-3/, /m-4/) -> 4 additional!
    assert.deepEqual(navResult.discoveredMovies, [
      'https://farsiplex.com/movies-2026/?orderby=date&order=DESC',
      'https://farsiplex.com/films-2026/?orderby=date&order=DESC',
      'https://farsiplex.com/m-3/?orderby=date&order=DESC',
      'https://farsiplex.com/m-4/?orderby=date&order=DESC'
    ]);
    assert.deepEqual(navResult.discoveredDiscover, ['https://farsiplex.com/new-front/']);
    assert.deepEqual(navResult.discoveredSeries, ['https://farsiplex.com/shows-2026/']);
    assert.deepEqual(navResult.rootCallsAfterDiscover, ['https://farsiplex.com/']);
    assert.equal(navResult.badReportEvil, false);
    assert.equal(navResult.badReportCross, false);
    assert.equal(navResult.badReportRoot, false);
    assert.equal(navResult.badReportPaged, false);
    assert.equal(navResult.goodReport, true);
    assert.deepEqual(navResult.afterReport, [
      'https://farsiplex.com/movies-2026/?orderby=date&order=DESC',
      'https://farsiplex.com/movie/?orderby=date&order=DESC'
    ]);
    assert.deepEqual(navResult.afterRefreshCandidates, navResult.afterReport);
    assert.deepEqual(navResult.afterRefreshDiscover, ['https://farsiplex.com/movies-v2/']);
    assert.equal(navResult.rootCallsAfterRefresh.length, 2, 'refresh() must allow a fresh discovery GET');
    assert.equal(navResult.cacheStillIntact, true);
    assert.deepEqual(navResult.redirectDiscover, []);

    // 5. No arbitrary URL remap, no pagination remap, no search remap, no unsafe URLs
    const noRemap = await page.evaluate(async () => {
      window.__rootCalls = [];
      FPRoutes.refresh();

      const passthroughCases = [
        'https://farsiplex.com/movie/page/2/',
        'https://farsiplex.com/movie/page/2/?orderby=date&order=DESC',
        'https://farsiplex.com/movie/?paged=2',
        'https://farsiplex.com/movie/?page=3',
        'https://farsiland.com/iran-movie-2025/page/2/',
        'https://farsiland.com/series-26/page/4/',
        'https://farsiplex.com/explore/?s=sample',
        'https://farsiplex.com/?s=sample',
        'https://farsiland.com/?s=sample',
        'https://farsiplex.com/movie/sample-12345678/',
        'https://farsiplex.com/tvshow/shah-gol/',
        'https://farsiplex.com/episode/shah-gol-ep1/',
        'https://farsiplex.com/about/',
        'https://farsiplex.com/',
        'https://farsiland.com/movies/sample/'
      ];

      const passthroughResults = [];
      for (const u of passthroughCases) {
        const c = await FPRoutes.candidates(u);
        const d = await FPRoutes.discover(u);
        passthroughResults.push({ u, c, d });
      }

      const rejectedCases = [
        'https://evil.com/movie/',
        'http://farsiplex.com/movie/',
        'https://user:pass@farsiplex.com/movie/',
        'javascript:alert(1)',
        '//evil.com/movie/',
        'https://farsiplex.com/movie/#frag',
        ''
      ];

      const rejectedResults = [];
      for (const u of rejectedCases) {
        const c = await FPRoutes.candidates(u);
        const d = await FPRoutes.discover(u);
        rejectedResults.push({ u, c, d });
      }

      return { passthroughResults, rejectedResults, rootCalls: window.__rootCalls.slice() };
    });

    for (const item of noRemap.passthroughResults) {
      assert.deepEqual(item.c, [item.u], 'must not remap non-logical/pagination/search URL: ' + item.u);
      assert.deepEqual(item.d, [], 'must not discover for non-logical/pagination/search URL: ' + item.u);
    }
    for (const item of noRemap.rejectedResults) {
      assert.deepEqual(item.c, [], 'must reject unsafe/external URL: ' + item.u);
      assert.deepEqual(item.d, [], 'must not discover for unsafe/external URL: ' + item.u);
    }
    assert.equal(noRemap.rootCalls.length, 0, 'non-logical/pagination/unsafe URLs must never fetch root');

    // 6. Safe operation on about:blank where localStorage throws SecurityError
    const blankPage = await context.newPage();
    blankPage.on('pageerror', err => pageErrors.push(err.message));
    await blankPage.goto('about:blank');
    await blankPage.evaluate(() => {
      window.XMLHttpRequest = function MockXHR() {
        this.open = () => {};
        this.send = () => { setTimeout(() => this.onerror && this.onerror(), 0); };
      };
    });
    await blankPage.addScriptTag({ content: routesScript });
    const blankCandidates = await blankPage.evaluate(() => FPRoutes.candidates('/explore/'));
    assert.deepEqual(blankCandidates, [
      'https://farsiplex.com/front/',
      'https://farsiplex.com/explore/'
    ]);

    assert.deepEqual(pageErrors, [], 'no uncaught page errors');
    assert.deepEqual(unexpectedNetwork, [], 'tests must never make real network requests');

    console.log(JSON.stringify({
      passed: [
        'startup non-blocking with bundled defaults and 2500ms remote timeout',
        'remote outage and invalid configs ignored without overwriting cache',
        'valid remote config sanitized, bounded to max 5 per group, and persisted to localStorage',
        'persisted config survives reload during remote outage and corrupt storage falls back safely',
        'root nav discovery extracts same-origin English labels, rejects evil/root/query/frag/external/pagination/body/footer, executes no scripts',
        'reportSuccess remembers verified paths per session and rejects invalid inputs',
        'refresh resets discovery attempts without clearing cache',
        'arbitrary URLs, pagination, search, and unsafe/external URLs never remap',
        'about:blank inaccessible localStorage handled safely'
      ],
      pageErrors,
      unexpectedNetwork
    }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
