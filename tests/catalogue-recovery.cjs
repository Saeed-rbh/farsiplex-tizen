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
    await script('search');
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
    await page.evaluate(() => {
      window.retry = false;
      FP.list = async url => {
        const u = new URL(url), q = u.searchParams.get('s');
        const fp = u.host === 'farsiplex.com', site = fp ? 'farsiplex' : 'farsiland';
        const cards = (count, label) => Array.from({length: count}, (_, i) => card(site, label + i));
        const page = u.pathname.includes('page');
        const next = u.origin + '/page/2/?s=' + q;
        calls.push(url);
        if (q === 'split') {
          if (!page) return {posts: fp ? cards(20,'A') : [], next};
          return {posts: fp ? [] : cards(20,'A').concat(cards(1,'Z'))};
        }
        if (q === 'emptySeries' || q === 'unknownSeries') {
          const row = card(site, q, fp ? 'tvshow' : 'tvshows');
          if (fp) row.episodeCount = null;
          FP.dateInfo = async () => {
            if (q === 'unknownSeries') throw Error('offline');
            return {episodeCount:0};
          };
          return {posts:[row]};
        }
        if (q === 'partial') {
          if (!page) return {posts: fp ? cards(20, 'A') : [], next};
          if (!fp) return {posts: cards(2, 'B')};
          if (!retry) throw Error('offline');
          return {posts: cards(1, 'C')};
        }
        if (q === 'cycle') {
          if (!fp) return {posts: []};
          if (calls.filter(x => x === url).length > 1) throw Error('repeated page');
          return {posts: page ? cards(1, 'K') : cards(20, 'K'), next};
        }
        if (q === 'wrong') return {posts: cards(20, 'W'), next: 'https://example.invalid/page/2/?s=wrong'};
        if (page) throw Error('offline');
        if (fp) return {posts: cards(25, 'M'), next: u.origin + '/movie/page/2/'};
        return {posts: []};
      };
    });
    const more = n => page.evaluate(n => FP.catalogue(n), n);
    const duplicates = await more((await results('split')).next);
    assert.deepEqual(duplicates.posts.map(p => p.title), ['Z0'], 'matches on a later page stay merged');
    for (const q of ['emptySeries','unknownSeries']) {
      const backup = await results(q);
      assert.equal(backup.posts.length, 1);
      assert.match(backup.posts[0].url, /farsiland/, 'preserve the other provider’s available episodes');
    }
    const first = await results('partial');
    const second = await more(first.next);
    assert.deepEqual(second.posts.map(p => p.title), ['B0','B1']);
    assert.equal(second.stale, true);
    assert.ok(second.next);
    await assert.rejects(more(second.next), /retry/i, 'offline pagination should have a retry path');
    await page.evaluate(() => { retry = true; });
    const third = await more(second.next);
    assert.deepEqual(third.posts.map(p => p.title), ['C0']);
    assert.equal(third.next, null);
    const repeated = await more((await results('cycle')).next);
    assert.equal(repeated.next, null);
    assert.equal(repeated.posts.length, 0);
    assert.equal((await results('wrong')).next, null);
    const movies = await more('/movie/');
    const buffered = await more(movies.next);
    assert.equal(buffered.posts.length, 5, 'already loaded titles remain reachable during a network failure');
    assert.equal(buffered.stale, true);
    for(let i = 0; i < 14; i++) await results('s' + i);
    const again = await more('/movie/');
    assert.equal((await more(again.next)).posts.length, 5, 'a cached first page retains a valid continuation');
    console.log('PASS degraded paging, retry, bounded duplicate pages, buffered titles and catalogue eviction');
    await page.evaluate(() => {
      FP.refresh();
      let down = true;
      FP.list = async url => {
        if (new URL(url).hostname==='farsiplex.com') {
          if (down) { down=false;throw Error('offline'); }
          return {posts:[card('farsiplex','Recovered')]};
        }
        return {posts:[card('farsiland','Available')]};
      };
    });
    assert.equal((await more('/movie/')).stale,true);
    const recovered = await more('/movie/');
    assert.equal(recovered.stale,false,'reopening a partial category retries the missing provider');
    assert.equal(recovered.posts.length,2);
    const late = await page.evaluate(async () => {
      FP.refresh();
      FP.list = url => new Promise(resolve => {
        if (url.includes('farsiplex')) window.finishOld=()=>resolve({posts:[card('farsiplex','Old')],next:'https://farsiplex.com/movie/page/2/'});
        else resolve({posts:[]});
      });
      const old = FP.catalogue('/movie/');
      FP.refresh();
      FP.list=async url=>({posts:[card(url.includes('farsiplex')?'farsiplex':'farsiland','New')]});
      await FP.catalogue('/movie/');
      finishOld();
      await old.catch(()=>{});
      return FP.catalogue('/explore/');
    });
    assert.equal(late.next,null,'previous fetch cannot set a stale paging cursor after refresh');
    console.log('PASS provider recovery and refresh isolation');
    console.log('PASS search isolation, partial results, retry, concurrent queries and media types');
  } finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
