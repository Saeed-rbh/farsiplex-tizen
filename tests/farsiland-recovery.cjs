'use strict';
const assert=require('node:assert/strict');
const run=require('./tv-fixture.cjs');
run(async ({page,key})=>{
  await page.waitForSelector('.home-row button');
  await page.evaluate(()=>{
    const show={title:'Sorkho Siah',url:'https://farsiland.com/tvshows/sorkho-siah/',episodes:[],seasons:[]};
    const ep={title:'Sorkho Siah Episode 10',url:'https://farsiland.com/episodes/sorkho-siah-ep10/',
      seriesTitle:show.title,seriesUrl:show.url,episodeNumber:10,seasonNumber:1,watch:{provider:'farsiland'}};
    FP.detail=async p=>p.url===ep.url?ep:show;
    FP.list=async()=>({posts:[]});
    FP.sources=async()=>[{label:'720p',url:'fixture'}];
    FPTV.detail(ep,true);
  });
  const dialog=title=>page.waitForFunction(t=>document.querySelector('#modal h3')?.textContent===t,title);
  await dialog('Choose source');
  await key(13);
  await dialog('No match on FarsiPlex');
  assert.match(await page.locator('#modal p').textContent(),/Episode 10/);
  assert.equal(await page.evaluate(()=>FPTV.focused.getAttribute('aria-label')),'Farsiland');
  await key(13);
  await dialog('Choose video quality');
  await key(10009);
  assert.ok(await page.locator('#modal').isHidden());

  const check=await page.context().browser().newPage();
  const remote=[];
  await check.route('**/*',r=>{
    const url=new URL(r.request().url());
    const body={
      '/movies/allergy/':'<div class="data"><h1>Allergy</h1><div class="extra"><span class="date">May 01, 2025</span></div></div><form id="watch" action="https://farsiland.buzz/redirect.php?id=abc"></form>',
      '/redirect.php':'<form id="watch" action="https://farsiland.buzz/movies/player/"><input name="q" value="720"><input name="postid" value="123"></form>',
      '/movies/player/':"<script>jwplayer('player').setup({sources:[{file:'h'},{file:'a'}]})</script>",
      '/play-adaptive-stream/':'<div id="player-option-1"><span class="title">720</span></div><iframe class="metaframe" src="/jwplayer/"></iframe>',
      '/jwplayer/':'<script>var jw = {"file":"https://pl.farsiplex.buzz/movie.mp4","file2":"https://pl.farsiland.buzz/movie.mp4"}</script>'
    }[url.pathname];
    if(!body){remote.push(url.hostname);return r.abort();}
    return r.fulfill({body,headers:{'access-control-allow-origin':'*'}});
  });
  for(const f of ['source','search','date-policy','farsiland','providers'])
    await check.addScriptTag({path:require('path').join(__dirname,'../app/js/'+f+'.js')});
  const result=await check.evaluate(async()=>{
    let d=await FP.detail({url:'https://farsiland.com/movies/allergy/'});
    TitleProviders.select=async(movie,provider)=>{
      if(movie.title!=='Allergy'||provider!=='FarsiPlex')throw Error('Wrong movie');
      return {watch:{id:'321'}};
    };
    const [choice]=await FP.sources(d.watch);
    let urls=await FP.resolve(choice.url);
    let wrong=false;
    try{await FP.resolve({...choice.url,quality:'480p'});}catch(_){wrong=true;}
    return {urls,wrong,site:TitleProviders.label(d)};
  });
  assert.deepEqual(result,{urls:['https://pl.farsiland.buzz/movie.mp4'],wrong:true,site:'Farsiland'});
  assert.deepEqual(remote,[]);
  console.log('PASS Farsiland movie mirror, quality isolation and missing Sorkho Siah episode feedback');
}).catch(e=>{console.error(e);process.exitCode=1;});
