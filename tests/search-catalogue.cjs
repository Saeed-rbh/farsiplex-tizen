// Exercise both catalog parsers and the source picker against local HTML.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

const fp = 'https://farsiplex.com', fl = 'https://farsiland.com';
function title(url, name, year, translation = '', other = {}) {
  return {url, name, year, translation, ...other};
}
const antik = title(fp + '/movie/antik-54f92f72/', 'Antik', 2025, '', {published:2026, original:'آنتیک'});
const antique = title(fl + '/movies/antik/', 'Antik', 2025, 'Antique / آنتیک', {published:2026, original:'آنتیک'});
const taxi = title(fp + '/tvshow/taxi-series/', 'Taxi', 2026);
const taxiFilm = title(fl + '/movies/taxi/', 'Taxi', 2015, '/ تاکسی');
const taxiSeries = title(fl + '/tvshows/taxi/', 'Taxi', 2026, 'Taxi / تاکسی');
const darya = title(fp + '/movie/darya-33445566/', 'Darya', 2018);
const sea = title(fl + '/movies/darya/', 'Sea / دریا Darya', 2025);
const safar = title(fp + '/movie/safar-44556677/', 'Safar', 2016);
const journey = title(fl + '/movies/safar/', 'Safar', 2024);
const film = title(fp + '/movie/simorgh/', 'Simorgh', 2025);
const series = title(fl + '/tvshows/simorgh/', 'Simorgh', 2025);
const results = new Map([
  ['تاکسی', [taxi,taxiFilm,taxiSeries]],
  ['آنتیک', [antik,antique]],
  ['antik', [antik,antique]],
  ['simorgh', [film,series]],
  ['darya', [darya,sea]],
  ['safar', [safar,journey]]
]);
const pages = new Map([...results.values()].flat().map(item => [item.url, item]));

function card(item) {
  const {url,name,year,translation} = item;
  if (url.startsWith(fp)) return `<article class="item">
    <div class="data"><h3><a href="${url}">${name}</a></h3>
    <span class="date">Oct. 12, ${year}</span></div></article>`;
  // Older pages flatten both labels. Current cards have a separate span.
  return `<div class="result-item"><article>
    <div class="title"><a href="${url}">${translation || name}</a>
      ${translation ? '<span>' + name + '</span>' : ''}</div>
    <div class="meta"><span class="year">${year}</span></div>
    <div class="details">A very long synopsis</div></article></div>`;
}
function detail(item) {
  const {name,year,published,original,url} = item;
  const episodes = !url.includes('/tvshow') ? '' : [1,2].map(n => `
    <li><div class="numerando">1 - ${n}</div>
    <div class="episodiotitle"><a href="/episodes/${name}-${n}/">${name} Episode ${n}</a>
    <span class="date">Oct. ${n===1 ? '12' : '19'}, ${year}</span></div></li>`).join('');
  return `<div class="data"><h1>${name}</h1>
    <div class="extra"><span class="date">Oct. 12, ${published || year}</span></div></div>
    <div class="sbox"><div class="custom_fields">Original title <b>${original || name}</b></div></div>
    <div id="seasons"><ul>${episodes}</ul></div>`;
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage();
    const errors = [], requests = [];
    let persianOnly = false, badDetail = false;
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const u = new URL(route.request().url()), q = u.searchParams.get('s');
      const respond = body => route.fulfill({body,contentType:'text/html; charset=utf-8',
        headers:{'access-control-allow-origin':'*'}});
      if (u.origin === 'http://tv.test') return respond('<!doctype html>');
      if ([fp,fl].includes(u.origin) && q !== null) {
        requests.push([u.origin,q]);
        const rows = persianOnly && q === 'Antik' ? [] : results.get(q.toLowerCase()) || [];
        return respond('<div class="search-page">' +
          rows.filter(r => r.url.startsWith(u.origin)).map(card).join('') + '</div>');
      }
      if (pages.has(u.href)) {
        const p = pages.get(u.href);
        return respond(badDetail && p === antique ? detail({...p,name:'Other',original:'دیگر'}) : detail(p));
      }
      errors.push('Unexpected request ' + u.href);
      return route.abort();
    });
    await page.goto('http://tv.test/');
    for (const name of ['source','search','date-policy','farsiland','providers'])
      await page.addScriptTag({path:path.resolve(__dirname,'../app/js',name+'.js')});
    const reset = async () => { requests.length = 0; await page.evaluate(() => FP.refresh()); };
    const search = q => page.evaluate(async query =>
      (await FP.catalogue('/?s=' + encodeURIComponent(query))).posts, q);
    const urls = rows => rows.map(p => p.url);
    const persian = await search('تاکسی');
    assert.deepEqual(urls(persian),[taxi.url,taxiFilm.url], 'keep series first even when its Persian alias is on the merged card');
    assert.equal(persian[0].episodeCount,2);
    assert.equal(persian[1].sub,'2015');
    await reset();
    assert.deepEqual(urls(await search('تَـاكسي')), urls(persian));
    assert.deepEqual(requests.sort(), [[fp,'تاکسی'],[fl,'تاکسی']].sort());
    await reset();
    assert.deepEqual(urls(await search('انتیک')), [antik.url]);
    assert.deepEqual(requests.map(r => r[1]), ['انتیک','انتیک','آنتیک','آنتیک']);
    assert.deepEqual(urls(await search('antik')), [antik.url]);
    const mixed = await search('simorgh');
    assert.deepEqual(urls(mixed), [film.url,series.url]);
    assert.equal(mixed[1].latestEpisodeDate,'Oct. 19, 2025');
    assert.deepEqual(urls(await search('darya')), [darya.url,sea.url], 'different years, flattened name');
    assert.deepEqual(urls(await search('safar')), [safar.url,journey.url], 'different years, same name');
    assert.deepEqual(urls(await search('unlisted')), []);
    assert.equal(await page.evaluate(() => FPSearch.normalize('  گُل‌برگ   ۱۲٣ ')), 'گل برگ 123');
    assert.ok(await page.evaluate(() => FPSearch.terms('آب‌وهوای ۲').length <= 3));

    const switchTo = (post, provider) => page.evaluate(([p,s]) => TitleProviders.select(p,s), [post,provider]);
    const first = await page.evaluate(p => FP.detail(p), {url:antik.url,title:'Antik',listedYear:2025});
    assert.equal(first.originalTitle,'آنتیک');
    const second = await switchTo(first,'Farsiland');
    assert.equal(second.url,antique.url);
    assert.equal(second.title,'Antik');
    assert.equal(second.listedYear,2025, 'publication date is separate from release year');
    assert.equal((await switchTo(second,'FarsiPlex')).url,antik.url);
    assert.equal((await switchTo({...first,title:'آنتیک'},'Farsiland')).url,antique.url);
    await reset();
    persianOnly = true;
    assert.equal((await switchTo(first,'Farsiland')).url,antique.url);
    assert.deepEqual(requests, [[fl,'Antik'],[fl,'آنتیک']], 'try the published Persian title on a miss');
    await reset();
    persianOnly = false;
    badDetail = true;
    await assert.rejects(switchTo(first,'Farsiland'), /verified/, 'do not trust a misleading result card');
    await assert.rejects(switchTo(mixed[0],'Farsiland'), /verified/, 'do not switch movie to series');
    assert.deepEqual(errors, []);
    console.log('PASS bilingual search, spellings, ranking, duplicates, remakes and verified source selection');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
