'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const fp='https://farsiplex.com';
const config = (group,values) => JSON.stringify({version:1,routes:{[fp]:{[group]:values}}});
const film = '<article class="item"><h3><a href="/movie/match/">Film</a></h3></article>';

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page = await browser.newPage();
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Test</title>'}));
    async function init({pages={},stored,remote,delay=0}={}){
      await page.goto('http://tv.test/');
      await page.evaluate(({pages,stored,remote,delay})=>{
        localStorage.clear();
        if(stored)localStorage.setItem('farsiplex.routes.v1',stored);
        window.pages=pages;
        window.remote=remote;
        window.calls=[];
        window.XMLHttpRequest=class {
          open(method,url){this.url=url;}
          send(){
            const config=this.url.includes('raw.githubusercontent.com/');
            calls.push(this.url);
            const data=config?{body:window.remote}:window.pages[this.url];
            setTimeout(()=>{
              this.responseURL=data?.url||this.url;
              this.status=data?.body?200:404;
              this.responseText=data?.body||'';
              this.onload();
            },config?delay:(data?.delay||0));
          }
        };
      },{pages,stored,remote,delay});
      for(const name of ['routes','source'])await page.addScriptTag({path:path.join(__dirname,'../app/js',name+'.js')});
    }
    const list = u=>page.evaluate(u=>FP.list(u),u);
    const requested=()=>page.evaluate(()=>calls);
    await init({pages:{
      [fp+'/']:{body:'<main><a href="/unrelated/">Movies</a><a class="search-btn" href="/home-new/">Go to Homepage <i></i></a></main><footer><a class="search-btn" href="/old/">Go to Homepage</a></footer>'},
      [fp+'/home-new/']:{body:film}
    }});
    assert.equal((await list('/explore/')).posts[0].title,'Film');
    assert.equal((await requested()).some(u=>/unrelated|\/old\//.test(u)),false);
    console.log('PASS explicit homepage link after both old routes vanish');

    await init({remote:config('movies',['/cinema/']),delay:60,pages:{[fp+'/cinema/']:{body:film}}});
    assert.equal((await list('/movie/')).posts[0].title,'Film','the background config must help the first failed load');
    assert.equal((await requested()).filter(x=>x===fp+'/movie/').length,1);
    await page.evaluate(newConfig=>{FP.refresh();window.remote=newConfig;delete pages['https://farsiplex.com/cinema/'];pages['https://farsiplex.com/films/']={body:'<article class=item><h3><a href="/movie/later/">Later</a></h3></article>'};},config('movies',['/films/']));
    assert.equal((await list('/movie/')).posts[0].title,'Later','manual refresh can accept updated paths');
    console.log('PASS config arrives after the original routes fail and refresh picks up changes');

    await init({stored:config('movies',['/a/','/b/','/c/','/d/','/e/']),pages:{[fp+'/movie/']:{body:film}}});
    assert.equal((await list('/movie/')).posts[0].title,'Film','five stale config paths must not displace bundled routes');
    console.log('PASS bounded config leaves built-in recovery available');

    await init({stored:config('movies',['/wrong-kind/','/redirect/','/ad/']),pages:{
      [fp+'/wrong-kind/']:{body:film.replace('/movie/','/tvshow/').replace('Film','Series')},
      [fp+'/redirect/']:{body:film.replace('Film','Redirect'),url:'https://example.invalid/home/'},
      [fp+'/ad/']:{body:film.replace('/movie/','https://example.invalid/movie/').replace('Film','External')},
      [fp+'/movie/']:{body:film+'<div class="pagination"><a class="next" href="https://example.invalid/page/2/">Next</a></div>'}
    }});
    const movies=await list('/movie/');
    assert.deepEqual(movies.posts.map(p=>p.title),['Film']);
    assert.equal(movies.next,null);
    assert.equal((await page.evaluate(()=>FPRoutes.candidates('/movie/')))[0],fp+'/movie/');
    console.log('PASS only matching catalogue pages are promoted');

    const fl='https://farsiland.com';
    await init({pages:{
      [fl+'/iran-movie-2025/']:{body:film.replace('/movie/','/movies/').replace('<h3>','<img src="/art.jpg" srcset="/small.jpg 200w, /big.jpg 600w"><h3>')},
      [fl+'/tvshows/test/']:{body:'<div class=data><h1>Series</h1></div><div class=poster><img src="/poster.jpg"></div><div id=seasons><li><img src="/still.jpg"><div class=episodiotitle><a href="/episodes/part1/">Part 1</a><a href="/movies/wrong/">Wrong</a><a href="https://example.invalid/episodes/part2/">Outside</a></div></li></div>'}
    }});
    const alt = (await list(fl+'/iran-movie-2025/')).posts[0];
    assert.equal(alt.image,fl+'/art.jpg');
    assert.deepEqual(alt.imageVariants.map(p=>p.url),[fl+'/small.jpg',fl+'/big.jpg']);
    const series=await page.evaluate(url=>FP.detail({url}),fl+'/tvshows/test/');
    assert.equal(series.detailImage,fl+'/poster.jpg');
    assert.deepEqual(series.episodes.map(p=>p.image),[fl+'/still.jpg']);
    console.log('PASS relative artwork and same-provider episode lists');

    await init({pages:{[fp+'/?s=repeat']:{body:film,delay:80}}});
    const race=await page.evaluate(async ({url,film})=>{
      const slow=FP.list(url);
      FP.refresh();
      pages[url]={body:film.replace('Film','Fresh')};
      const fresh=await FP.list(url);
      await slow;
      const cached=await FP.list(url);
      return [fresh.posts[0].title,cached.posts[0].title,calls.filter(u=>u===url).length];
    },{url:fp+'/?s=repeat',film});
    assert.deepEqual(race,['Fresh','Fresh',2],'old pending requests must not be reused or repopulate a refreshed cache');
    console.log('PASS refreshed reads ignore prior in-flight requests');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
