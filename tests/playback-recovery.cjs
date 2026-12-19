'use strict';
const assert = require('node:assert/strict');
const run = require('./tv-fixture.cjs');

run(async ({page,key}) => {
  await page.waitForSelector('.home-row .tile');
  await page.evaluate(() => {
    window.seeks=[];window.opened=[];
    window.webapis={avplay:{
      open(url){opened.push(url);},setListener(l){window.events=l;},
      setDisplayRect(){},setDisplayMethod(){},prepareAsync(ok){ok();},
      getDuration(){return 600000;},play(){},stop(){},pause(){},close(){},
      seekTo(ms,ok){seeks.push(ms);if(window.delaySeek)window.finishSeek=ok;else ok();}
    }};
    window.sources=[{label:'1080p',server:'A'},{label:'720p',server:'B'},{label:'480p',server:'C'}];
    window.start=(i,resume=0,urls=['first','backup'])=>{
      TVPlayer.start('Film '+i,urls,()=>{},{
        post:movie(i),resume,quality:sources[0],qualitySources:sources,
        resolveQuality:source=>new Promise(resolve=>{window.finishQuality=()=>resolve([source.server]);})
      });
    };
  });
  const stop = () => key(413);
  const position = i => page.evaluate(i=>WatchHistory.get(movie(i).url)?.position,i);
  await page.evaluate(() => {
    start(1);
    events.oncurrentplaytime(83000);
    TVPlayer.key(39);
    TVPlayer.key(413);
  });
  assert.equal(await position(1),83,'Stop during the seek delay saves the confirmed position');
  await page.evaluate(() => {
    start(2);
    events.oncurrentplaytime(100000);
    window.delaySeek=true;
    TVPlayer.key(39);
  });
  await page.waitForFunction(()=>!!window.finishSeek);
  await page.evaluate(()=>{TVPlayer.key(39);finishSeek();TVPlayer.key(10009);window.delaySeek=false;});
  assert.equal(await position(2),110,'Back between two seeks saves the completed first hop');
  console.log('PASS stop during a pending or queued seek keeps confirmed progress');

  await page.evaluate(()=>{start(3,180);TVPlayer.key(37);});
  await page.waitForFunction(()=>seeks[seeks.length-1]===170000);
  await page.evaluate(()=>{TVPlayer.key(19);events.onerror();});
  assert.equal(await page.evaluate(()=>seeks[seeks.length-1]),170000,'fallback must keep a rewind');
  assert.equal(await page.evaluate(()=>TVPlayer.paused),true);
  await stop();
  console.log('PASS rewind and pause persist on fallback');
}).catch(err=>{console.error(err);process.exitCode=1;});
