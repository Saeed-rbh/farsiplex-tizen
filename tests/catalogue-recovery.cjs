'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH});
  try {
    const page = await browser.newPage();
    const script = name => page.addScriptTag({path: path.join(__dirname, '../app/js', name + '.js')});
    await script('source');
    await script('date-policy');
    await page.evaluate(() => {
      window.FL_CATALOGUE = {movies: [], series: [], fpMovies: [], fpSeries: []};
      window.card = (site, title, type = 'movie') => ({
        url: 'https://' + site + '.com/' + type + '/' + encodeURIComponent(title) + '/',
        title, episodeCount: 2, headerDate: '2026'
      });
      window.calls = [];
      FP.list = async url => {
        const u = new URL(url);
        calls.push(url);
        const q = u.searchParams.get('s');
        const primary = u.hostname === 'farsiplex.com';
        if (!q) return {posts: primary ? [card('farsiplex', 'Shared')] : []};
        if (q === 'both' || q === 'fpDown' && primary || q === 'flDown' && !primary) throw Error('offline');
        if (q === 'mixed') return {posts: [primary ? card('farsiplex', 'Shared') : card('farsiland', 'Shared', 'tvshows')]};
        return {posts: [card(primary ? 'farsiplex' : 'farsiland', 'Shared')]};
      };
    });
    await script('farsiland');
    const results = q => page.evaluate(q => FP.catalogue('/?s=' + q), q);
    const one = await results('fpDown');
    assert.equal(one.posts.length, 1, 'a failed provider’s index must not hide the only live result');
    assert.match(one.posts[0].url, /farsiland/);
    assert.equal(one.stale, true);
    assert.equal(one.offline, false);
    const two = await results('flDown');
    assert.match(two.posts[0].url, /farsiplex/);
    await assert.rejects(results('both'), /Search sources are unavailable/);
    const retry = await results('healthy');
    assert.equal(retry.stale, false);
    assert.equal(retry.posts.length, 1);
    assert.match(retry.posts[0].url, /farsiplex/);
    assert.equal((await results('mixed')).posts.length, 2, 'a movie and a series can share a name');
    const parallel = await Promise.all(['fpDown','flDown','healthy'].map(results));
    assert.deepEqual(parallel.map(r => r.stale), [true, true, false]);
    assert.equal(await page.evaluate(() => calls.length), 16, 'two requests per search, no unrelated index requests');
    console.log('PASS search isolation, partial results, retry, concurrent queries and media types');
  } finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
