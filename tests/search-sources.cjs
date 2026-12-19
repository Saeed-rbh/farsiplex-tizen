'use strict';
const assert = require('node:assert/strict');
const run = require('./tv-fixture.cjs');

run(async ({page, key}) => {
  const press = async (...keys) => { for (const code of keys) await key(code); };
  await page.waitForSelector('.home-row button');
  await page.evaluate(() => {
    window.fpFilm = {url:'https://farsiplex.com/movie/antik/', title:'Antik', originalTitle:'آنتیک',
      _releaseNumber:Date.UTC(2026,9,6), episodes:[], seasons:[], watch:{id:'1'}};
    window.flFilm = {...fpFilm,url:'https://farsiland.com/movies/antik/',watch:{id:'2'}};
    FP.catalogue = async () => ({posts:[fpFilm]});
    FP.detail = async p => p.url === fpFilm.url ? fpFilm : flFilm;
    FP.list = async url => {
      const u = new URL(url);
      if (u.searchParams.get('s') !== 'Antik') return {posts:[]};
      return {posts:[u.hostname === 'farsiland.com' ?
        {url:flFilm.url,title:'Antique',aliases:['آنتیک']} : fpFilm]};
    };
  });
  await press(10252,38,13);
  const field = page.locator('.search-box input');
  await field.fill('آنتیک');
  await field.press('Enter');
  await page.waitForSelector('.grid .tile');
  await key(13);
  for (const from of ['FarsiPlex','Farsiland']) {
    const to = from === 'FarsiPlex' ? 'Farsiland' : 'FarsiPlex';
    await page.getByRole('button',{name:'Source: '+from,exact:true}).waitFor();
    await press(39,39,13);
    await page.waitForSelector('#modal .choice');
    assert.equal(await page.locator('#modal .choice:not([data-current-provider]) small').textContent(),
      'Find this title on '+to);
    if (to === 'Farsiland') await key(40);
    assert.equal(await page.evaluate(() => FPTV.focused.getAttribute('aria-label')),to);
    await key(13);
    await page.getByRole('button',{name:'Source: '+to,exact:true}).waitFor();
    assert.equal(await page.evaluate(() => FPTV.screen.post.watch.id), to === 'Farsiland' ? '2' : '1');
  }
  await key(10009);
  assert.equal(await page.evaluate(() => FPTV.focused._post.title),'Antik');
  await key(10009);
  assert.equal(await field.inputValue(),'آنتیک');

  await page.evaluate(() => {
    const fp = {...fpFilm,url:'https://farsiplex.com/tvshow/shah-gol/',title:'Shah Gol',originalTitle:'شاه گل'};
    const fl = {...fp,url:'https://farsiland.com/tvshows/shah-gol/'};
    window.sourceEpisode = {url:'https://farsiplex.com/episode/shah-gol-ep17/',title:'Shah Gol: 1x17',
      seriesUrl:fp.url,seasonNumber:1,episodeNumber:17};
    const ep = {url:'https://farsiland.com/episodes/shah-gol-ep17/',title:'Shah Gol Episode 17',
      seriesUrl:fl.url,seriesTitle:fl.title,sub:'1 - 17',seasonNumber:1,episodeNumber:17};
    fl.episodes = [ep];
    FP.list = async u => {
      if (!u.includes('?s=')) {
        if (window.fault === 'origin') return {posts:[]};
        throw Error('A known conflict must not fall back to the episode feed');
      }
      if (window.fault === 'origin') return {posts:[{...fl,url:'https://other.invalid/tvshows/shah-gol/'}]};
      if (window.fault === 'ambiguous') return {posts:[fl,{...fl,url:fl.url+'second/'}]};
      return {posts:[fl]};
    };
    FP.detail = async p => {
      if (p.url === fp.url) return fp;
      if (p.url === fl.url) {
        if (window.fault === 'year') return {...fl,_releaseNumber:Date.UTC(2018,1,1)};
        if (window.fault === 'missing') return {...fl,episodes:[]};
        if (window.fault === 'unverified') return {...fl,hasPublishedTitle:false};
        return fl;
      }
      if (p.url !== ep.url) throw Error('Unexpected target '+p.url);
      if (window.fault === 'season') return {...ep,seasonNumber:2};
      if (window.fault === 'episode') return {...ep,episodeNumber:18};
      if (window.fault === 'parent') return {...ep,seriesUrl:fl.url+'other/'};
      return ep;
    };
    window.selectEpisode = fault => {
      window.fault = fault;
      return TitleProviders.select(sourceEpisode,'Farsiland');
    };
  });
  assert.equal((await page.evaluate(() => selectEpisode('ok'))).episodeNumber,17);
  for (const reason of ['year','ambiguous','origin','missing','unverified','season','episode','parent']) {
    await assert.rejects(page.evaluate(reason => selectEpisode(reason),reason), /verified/, reason);
  }
  console.log('PASS search → detail → both sources → Back, plus episode identity and conflict checks');
}).catch(e => {console.error(e);process.exitCode=1;});
