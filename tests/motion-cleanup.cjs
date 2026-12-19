'use strict';
const assert = require('node:assert/strict');
const run = require('./tv-fixture.cjs');

run(async ({page})=>{
  await page.waitForSelector('.home-row .tile');
  const measure=await page.evaluate(()=>{
    const picker=document.getElementById('episode-picker'),list=document.getElementById('episode-picker-list');
    document.getElementById('player').classList.remove('hidden');
    picker.classList.remove('hidden');
    for(let i=0;i<100;i++){
      const b=document.createElement('button');
      b.className='episode';
      b.innerHTML='<span class="episode-thumb"><span>Artwork</span></span><span>Part '+i+'</span>';
      list.appendChild(b);
    }
    list.scrollLeft=list.children[50].offsetLeft;
    const before=list.children[50].getBoundingClientRect().left;
    const get=window.getComputedStyle;
    let styles=0;
    window.getComputedStyle=function(el){styles++;return get.call(window,el);};
    const start=performance.now();
    TVGlass.exit(picker,true);
    const time=performance.now()-start;
    window.getComputedStyle=get;
    const copy=document.querySelector('.motion-exit');
    const selected=Array.from(copy.querySelectorAll('button')).find(b=>b.textContent.endsWith('Part 50'));
    const after=selected?.getBoundingClientRect().left;
    picker.classList.add('hidden');
    document.getElementById('player').classList.add('hidden');
    return {styles,time,before,after};
  });
  console.log('Closing a 100-episode picker',measure);
  assert.ok(Math.abs(measure.before-measure.after)<2,'the closing overlay must keep the actual scroll position');
  assert.ok(measure.styles<100,'closing should only sample styles for visible episodes');
  await page.evaluate(()=>{
    TVGlass.backdropOut(document.getElementById('backdrop'),'linear-gradient(#abc,#123)');
    window.otherAnimation=document.getElementById('clock').animate([{opacity:1},{opacity:0.9}],{duration:5000});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await page.locator('.backdrop-out,.motion-exit').count(),0,'canceled fades must not mask the next title');
  assert.notEqual(await page.evaluate(()=>otherAnimation.playState),'idle','changing motion settings must leave unrelated UI alone');
  console.log('PASS scroll-preserving exit and reduced motion cleanup');
}).catch(err=>{console.error(err);process.exitCode=1;});
