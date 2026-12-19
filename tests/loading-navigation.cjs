'use strict';
const assert = require('node:assert/strict');
const run = require('./tv-fixture.cjs');

run(async ({page,key,focus}) => {
  await page.waitForSelector('.home-row .tile');
  await page.evaluate(() => {
    FP.catalogue = () => new Promise(resolve => { window.complete = resolve; });
    FPTV.loadList('/movie/','Movies',false);
    FPGlassRail.close(false);
    FPTV.back();
  });
  await page.waitForSelector('#modal:not(.hidden)');
  await page.evaluate(() => complete({posts:[movie(5)]}));
  assert.equal(await page.evaluate(() => !!FPTV.focused.closest('#modal')), true);
  await key(10009);
  assert.equal(await page.evaluate(() => FPTV.screen.kind),'list','a completed request must survive the exit dialog');
  assert.equal(await page.evaluate(() => FPTV.focused._post.title),'Film 5');
  assert.equal(await page.locator('#view').getAttribute('aria-busy'), 'false');
  console.log('PASS completed list survives a modal');

  await page.evaluate(() => {
    FP.catalogue = async path => {
      if (path === 'next') return new Promise(resolve => {window.finishNext=resolve;});
      return {posts:Array.from({length:21},(_,i)=>movie(i)),next:'next'};
    };
    FPTV.loadList('/?s=deferred','Search: deferred',false);
  });
  await page.waitForSelector('.grid .tile');
  await focus('.grid .tile:last-child');
  await key(40);
  await page.waitForSelector('.pagination-loading');
  await key(13);
  await page.waitForSelector('.details');
  await page.evaluate(() => {
    finishNext({posts:[movie(21)]});
    FP.catalogue=() => new Promise(resolve => {window.retryPage=resolve;});
  });
  await key(10009);
  // Restoring scroll may prefetch before Down. Verify the new screen owns
  // a usable request in either order, then check the resulting focus.
  await key(40);
  await page.waitForFunction(() => !!window.retryPage);
  await page.evaluate(() => retryPage({posts:[movie(21)]}));
  await page.waitForFunction(() => FPTV.focused._post.title === 'Film 21');
  assert.equal(await page.locator('.grid .tile').count(),22);
  console.log('PASS Back during pagination keeps remote paging usable');

  await page.evaluate(() => {
    TVExperience.cached = () => null;
    FP.catalogue = async () => ({posts:[movie(1),movie(2),show(1)],next:'more'});
    FPTV.loadList('/explore/','Discover',false);
  });
  await page.waitForSelector('[data-home-group=movies] .tile');
  await page.evaluate(() => {FP.catalogue=async () => ({posts:[show(2),movie(3)]});});
  await focus('[data-home-group=movies] .tile:last-child');
  await key(39);
  await page.waitForFunction(() => FPTV.screen.posts.length === 5);
  assert.equal(await page.evaluate(() => FPTV.focused._post.title),'Film 3','Right must stay on Movies');
  console.log('PASS Right stays in the same home row across pages');
  await page.evaluate(() => {
    let requests = 0;
    FP.catalogue = (path, progress, partial) => {
      if (++requests === 1) {
        partial({posts:[movie(1),movie(2)]});
        return new Promise(resolve => {window.late=resolve;});
      }
      return Promise.resolve({posts:[movie(3),movie(2),movie(1)]});
    };
    FPTV.loadList('/movie/','Movies',false);
  });
  await focus('.grid .tile:nth-child(2)');
  await key(13);
  await page.waitForSelector('.details');
  await page.evaluate(() => late({posts:[movie(4)]}));
  await key(10009);
  assert.equal(await page.evaluate(() => FPTV.screen.refreshing),false,'Back must complete an interrupted preview');
  assert.equal(await page.locator('.grid .tile').count(),3);
  assert.equal(await page.evaluate(() => FPTV.focused._post.title),'Film 2');
  console.log('PASS returning from a preview resumes the list refresh');
}).catch(err => {console.error(err);process.exitCode=1;});
