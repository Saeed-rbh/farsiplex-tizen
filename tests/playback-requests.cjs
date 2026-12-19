'use strict';
const assert = require('node:assert/strict');
const run = require('./tv-fixture.cjs');

run(async ({page,key,focus}) => {
  await page.waitForSelector('.home-row .tile');
  await page.evaluate(()=>{
    window.calls=0;window.playCount=0;
    window.startVideo = TVPlayer.start;
    TVPlayer.start=()=>{playCount++;};
    TitleProviders.select=async p=>p;
    FP.sources=()=>{calls++;return new Promise(resolve=>{window.qualities=()=>resolve([{url:'fixture',label:'720p',server:'Test'}]);});};
    FP.resolve=()=>new Promise(resolve=>{window.video=()=>resolve(['fixture']);});
    FPTV.detail(movie(4),true);
  });
  const watch = async () => {
    await focus('.actions button');
    await key(13);
    await page.waitForSelector('#modal .choice');
    await key(13);
    await page.waitForSelector('#app-loading:not(.hidden)');
  };
  await watch();
  await key(13);
  assert.equal(await page.locator('#modal').isHidden(),true,'OK must not re-open the provider picker during loading');
  await key(10009);
  assert.equal(await page.evaluate(()=>FPTV.screen.kind),'detail','Back should cancel the pending request only');
  await page.evaluate(()=>qualities());
  assert.equal(await page.locator('#modal').isHidden(),true,'late qualities must not open a dialog');
  assert.equal(await page.locator('#app-loading').isHidden(),true);

  await watch();
  await page.evaluate(()=>qualities());
  await page.waitForSelector('.quality-modal');
  await key(13);
  await key(13);
  assert.equal(await page.locator('#modal').isHidden(),true,'a second OK during resolution must not start another flow');
  await key(10009);
  await page.evaluate(()=>video());
  assert.equal(await page.evaluate(()=>playCount),0,'a cancelled resolution must never start the player');
  await watch();
  await page.evaluate(()=>qualities());
  await key(13);
  await page.evaluate(()=>video());
  assert.deepEqual(await page.evaluate(()=>[calls,playCount]),[3,1]);
  console.log('PASS repeated OK, Back while loading and late movie callbacks');
}).catch(err=>{console.error(err);process.exitCode=1;});
