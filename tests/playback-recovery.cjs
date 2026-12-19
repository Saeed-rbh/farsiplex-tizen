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
      getDuration(){return 600000;},play(){},stop(){if(window.seekBusy)window.overlap=true;},pause(){},close(){if(window.seekBusy)window.overlap=true;},
      seekTo(ms,ok){seeks.push(ms);if(window.delaySeek){window.seekBusy=true;window.finishSeek=()=>{window.seekBusy=false;ok();};}else ok();}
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

  await page.evaluate(()=>{
    start(4);
    events.oncurrentplaytime(90000);
    document.querySelector('#player-controls [data-action=quality]').click();
    document.querySelectorAll('#player-options-list button')[1].click();
  });
  await page.waitForFunction(()=>typeof finishQuality==='function');
  await page.evaluate(()=>{events.onerror();finishQuality();});
  assert.equal(await page.locator('#player-options').getAttribute('aria-busy'),'false','server failure must cancel the open quality request');
  assert.equal(await page.locator('#player-options').isHidden(),true);
  assert.equal(await page.evaluate(()=>opened[opened.length-1]),'backup');
  await page.evaluate(()=>{window.finishQuality=null;events.onerror();});
  await page.waitForFunction(()=>!!window.finishQuality);
  await page.evaluate(()=>finishQuality());
  assert.equal(await page.evaluate(()=>opened[opened.length-1]),'B');
  await page.evaluate(()=>{window.finishQuality=null;events.onerror();});
  await page.waitForFunction(()=>!!window.finishQuality);
  await page.evaluate(()=>finishQuality());
  assert.equal(await page.evaluate(()=>opened[opened.length-1]),'C');
  await page.evaluate(()=>events.onerror());
  assert.match(await page.locator('#player-status').textContent(),/unavailable/i);
  await page.evaluate(()=>events.onstreamcompleted());
  assert.equal(await page.evaluate(()=>TVPlayer.open),true,'late completion from a failed source must be ignored');
  await key(13);
  assert.equal(await page.locator('#player-options').isVisible(),true,'OK offers manual recovery after automatic fallback');
  await stop();
  console.log('PASS quality selection during server failure cancels cleanly and subsequent errors recover');

  await page.evaluate(()=>{
    window.finishQuality=null;
    start(5,0,['only']);
    document.querySelector('#player-controls [data-action=quality]').click();
    events.onerror();
  });
  await page.waitForFunction(()=>!!window.finishQuality);
  assert.equal(await page.locator('#player-options').isHidden(),true,'recovery must own the current source');
  await stop();
  await page.evaluate(()=>finishQuality());
  assert.equal(await page.evaluate(()=>TVPlayer.open),false);

  await page.evaluate(()=>{
    window.delaySeek=true;window.finishSeek=null;
    start(6);
    events.oncurrentplaytime(200000);
    TVPlayer.key(39);
  });
  await page.waitForFunction(()=>!!window.finishSeek);
  await page.evaluate(()=>{TVPlayer.key(413);events.onerror();finishSeek();});
  assert.equal(await page.evaluate(()=>TVPlayer.open),false,'Stop must win over a simultaneous seek failure');
  assert.equal(await position(6),200);
  assert.equal(await page.evaluate(()=>!!window.overlap),false,'AVPlay teardown must wait for a pending seek callback even after a stream error');
  console.log('PASS cancellation while recovering or exiting a seek');
}).catch(err=>{console.error(err);process.exitCode=1;});
