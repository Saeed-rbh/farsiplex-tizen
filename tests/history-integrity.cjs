'use strict';
const assert = require('node:assert/strict');
const run = require('./tv-fixture.cjs');

run(async ({page}) => {
  await page.waitForSelector('.home-row .tile');
  const result = await page.evaluate(() => {
    window.episode = i => ({url:'https://farsiplex.com/episode/part-' + i + '/', title:'Part ' + i,seriesUrl:show(1).url});
    const h = WatchHistory;
    h.save(episode(1),55,600);
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value) {
      if(key === 'farsiplex.progress.v1') throw new DOMException('full','QuotaExceededError');
      return original.call(this,key,value);
    };
    const saved = h.save(episode(2),120,600);
    const afterFailure = h.continueList().map(p => p.title);
    h.attachParent({...episode(1),seriesUrl:show(2).url});
    Storage.prototype.setItem = original;
    return {saved, afterFailure, current: h.continueList().map(p => p.title),parent:h.get(episode(1).url).seriesUrl};
  });
  const counts = await page.evaluate(() => {
    const h=WatchHistory,NativeURL=window.URL;
    localStorage.setItem('farsiplex.progress.v1',JSON.stringify(Array.from({length:100},(_,i)=>({...movie(i),position:100,updated:i}))));
    localStorage.setItem('farsiplex.watched.v1',JSON.stringify(Array.from({length:1000},(_,i)=>({...episode(i),updated:i}))));
    let urls=0;
    window.URL = class extends NativeURL {constructor(...args){super(...args); urls++;}};
    h.get(movie(1).url);h.isWatched(episode(1).url);
    const initial=urls;
    urls=0;
    const start=performance.now();
    for(let i=0;i<20;i++) {
      if (!h.isWatched(episode(999-i).url) || h.get(movie(i).url).position!==100) throw Error('history not found');
    }
    const ms=performance.now()-start;
    window.URL=NativeURL;
    return {initial,urls,ms};
  });
  console.log('History cost for 20 cards', counts);
  assert.equal(result.saved,false);
  assert.deepEqual(result.afterFailure,['Part 1']);
  assert.deepEqual(result.current,['Part 1']);
  assert.equal(result.parent,'https://farsiplex.com/tvshow/show-1/','a failed relink must leave the previous record intact');
  console.log('PASS failed progress writes retain the last usable episode');
  assert.ok(counts.urls<=80,'warm lookups must not reparse every stored URL for each card');
  const after = await page.evaluate(() => {
    const h=WatchHistory;
    h.get(movie(1).url).position=999;
    const persisted=h.get(movie(1).url).position;
    localStorage.setItem('farsiplex.watched.v1','invalid');
    localStorage.setItem('farsiplex.progress.v1','invalid');
    const reset=[h.isWatched(episode(1).url),h.list().length];
    h.save(episode(8),110,600);
    h.markWatched(episode(10),true);
    return {persisted,reset,saved:h.get(episode(8).url).position,watched:h.isWatched(episode(10).url)};
  });
  assert.deepEqual(after,{persisted:100,reset:[false,0],saved:110,watched:true});
  console.log('PASS history indexes stay coherent after direct storage changes and corruption');
}).catch(err => {console.error(err);process.exitCode=1;});
