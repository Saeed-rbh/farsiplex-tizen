'use strict';
const assert = require('node:assert/strict');
const run = require('./tv-fixture.cjs');

run(async ({page,key}) => {
  await page.waitForSelector('.home-row .tile');
  const checked = await page.evaluate(()=>{
    const key='farsiplex.following.v1';
    window.ep = i => ({
      url:'https://farsiplex.com/episode/part-'+i+'/', title:'Part '+i,
      seriesUrl:show(3).url, seriesTitle:'Show 3'
    });
    localStorage.setItem(key,JSON.stringify([{...show(3),episodes:Array.from({length:100},(_,i)=>ep(i))}]));
    const isWatched=WatchHistory.isWatched;
    let checks=0;
    WatchHistory.isWatched=u=>{checks++;return isWatched(u);};
    const length=TVExperience.newEpisodes().length;
    WatchHistory.isWatched=isWatched;
    return [length,checks];
  });
  assert.deepEqual(checked,[40,40],'stop scanning once the row is full');
  await page.evaluate(()=>{
    const key='farsiplex.following.v1';
    localStorage.setItem(key,JSON.stringify([
      {...show(1),episodes:'bad'},null,
      {...show(3),episodes:[null,{},ep(2),ep('2-123abc45'),ep(3),ep(4)]}
    ]));
    WatchHistory.save(ep(3),30,600);
    WatchHistory.markWatched(ep(4),true);
  });
  assert.deepEqual(await page.evaluate(()=>TVExperience.newEpisodes().map(x=>x.title)),['Part 2']);
  console.log('PASS malformed entries, duplicate permalinks and bounded following checks');
  await page.evaluate(()=>{
    localStorage.removeItem('farsiplex.following.v1');
    localStorage.removeItem('farsiplex.progress.v1');
    TVExperience.checkFollowing=cb=>{window.changed=cb;};
    FPTV.loadList('/explore/','Discover',false);
  });
  await page.waitForFunction(()=>!!window.changed);
  await page.evaluate(()=>{
    localStorage.setItem('farsiplex.following.v1', JSON.stringify([{...show(3),episodes:[ep(2)]}]));
    changed();
  });
  assert.deepEqual(await page.locator('.home-section').evaluateAll(nodes=>nodes.map(n=>n.dataset.homeGroup)),['following','tvshows','movies']);
  assert.equal(await page.evaluate(()=>FPTV.focused._post.title),'Show 1');
  await key(38);
  assert.equal(await page.evaluate(()=>FPTV.focused._post.title),'Part 2');
  console.log('PASS late following checks retain focus and shelf order');
}).catch(err=>{console.error(err);process.exitCode=1;});
