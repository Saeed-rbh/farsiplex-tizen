/* Public catalogue aggregation. Website scripts and login/download forms are never executed. */
(function () {
  'use strict';
  if (window.FP_DISABLE_EXTRA_SOURCE) return;
  var api=window.FP, originalCatalogue=api.catalogue, originalSources=api.sources, originalResolve=api.resolve, originalRefresh=api.refresh, originalDetail=api.detail;
  var seed=window.FL_CATALOGUE||{movies:[],series:[],checked:0}, states={}, serial=0, jobs={}, cursors={}, force=false, catalogueTime=Date.now(), unavailable={};
  function name(s){return String(s||'').toLowerCase().replace(/[\s\-_:،,.!؟?'’"()\u200c]+/g,'');}
  function isSeries(p){return /\/tvshows?\//.test(p.url);}
  function fetchPage(u){return api.list(u);}
  function isolate(p,key){var failures=unavailable;return p.catch(function(){failures[key]=true;return [];});}
  function collect(u,progress,label){var seen={},posts=[],urls={};function page(next){if(urls[next]||Object.keys(urls).length>=100)return Promise.reject(new Error('Invalid catalogue pagination.'));urls[next]=true;return fetchPage(next).then(function(r){r.posts.forEach(function(p){if(!seen[p.url]){seen[p.url]=true;posts.push(p);}});if(progress)progress('Loading '+label+'… '+posts.length+' titles');if(r.next){var a=new URL(next),b=new URL(r.next);if(a.hostname!==b.hostname||!b.pathname.startsWith(a.pathname.split('/page/')[0]))throw new Error('Unexpected catalogue page.');return page(r.next);}return posts;});}return page(u);}
  // Read only the current source page. The bundled public index supplies older
  // titles for date sorting without crawling every remote page on app startup.
  function fpIndex(type,progress){var bucket=jobs,failures=unavailable,pages=cursors,key='fp-'+type;if(jobs[key])return jobs[key];var saved=seed[type==='movies'?'fpMovies':'fpSeries']||[];
    jobs[key]=fetchPage('https://farsiplex.com/'+(type==='movies'?'movie/?orderby=date&order=DESC':'tvshow/?orderby=modified&order=DESC')).then(function(r){delete failures[key];pages[key]=r.next;var present={};r.posts.forEach(function(p){present[api.permalinkKey(p.url)]=true;});return r.posts.concat(saved.filter(function(p){return !present[api.permalinkKey(p.url)];}).map(function(p){return Object.assign({},p);}));},function(e){delete bucket[key];failures[key]=true;if(saved.length)return saved.map(function(p){return Object.assign({},p);});throw e;});return jobs[key];}
  function flIndex(type,progress,deep){var bucket=jobs,failures=unavailable,pages=cursors,path=type==='movies'?'/iran-movie-2025/':'/series-26/',saved=seed[type]||[],key='fl-'+type+(deep?'-full':'');if(jobs[key])return jobs[key];
    jobs[key]=(deep?collect('https://farsiland.com'+path,progress,'Farsiland'):fetchPage('https://farsiland.com'+path).then(function(r){delete failures[key];pages[key]=r.next;var present={};r.posts.forEach(function(p){present[p.url]=true;});return r.posts.concat(saved.filter(function(p){return !present[p.url];}));})).then(function(posts){var known={};saved.forEach(function(p){known[p.url]=p;});posts.forEach(function(p){var old=known[p.url];if(old&&old.latestEpisodeDate){p.latestEpisodeDate=old.latestEpisodeDate;p._latestNumber=old._latestNumber;p.sub='Series';}});return posts;},function(e){delete bucket[key];failures[key]=true;if(saved.length)return saved.map(function(p){return Object.assign({},p);});throw e;});return jobs[key];
  }
  function titleKey(p){
    if(/\/episodes?\//.test(p.url))return 'episode:'+api.permalinkKey(p.url);
    return (isSeries(p)?'series:':'movie:')+(name(p.title)||p.url);
  }
  function dedupe(fp,fl){var names={},urls={};fp.forEach(function(p){names[titleKey(p)]=true;urls[p.url]=true;});var extras=fl.filter(function(p){var n=titleKey(p);if(names[n]||urls[p.url])return false;names[n]=true;urls[p.url]=true;return true;});return{primary:fp,extras:extras};}
  // Each movie source supplies upload order. Interleave the two ordered lists;
  // release dates are deliberately not presented as upload timestamps.
  function interleave(a,b){var out=[];for(var i=0;i<Math.max(a.length,b.length);i++){if(a[i])out.push(a[i]);if(b[i])out.push(b[i]);}return out;}
  function snapshot(posts,label,keys,owner){
    var id=++serial;
    keys=keys||[];
    states[id]={posts:posts,label:label,owner:owner,stale:keys.some(function(k){return !!unavailable[k];}),
      offline:!!keys.length&&keys.every(function(k){return !!unavailable[k];}),
      remote:keys.map(function(key){return {next:cursors[key]||null,seen:{}};})};
    Object.keys(states).slice(0,-12).forEach(function(k){
      // Never return a cached first page whose continuation has been evicted.
      if(states[k].owner&&jobs[states[k].owner]===states[k].job)delete jobs[states[k].owner];
      delete states[k];
    });
    if(owner)states[id].job=jobs[owner];
    return states[id];
  }
  function slice(id,start){var s=states[id];if(!s)throw new Error('The catalogue has refreshed. Choose Refresh to reload it.');return{stale:!!s.stale,offline:!!s.offline,posts:s.posts.slice(start,start+20),next:start+20<s.posts.length||(s.remote||[]).some(function(c){return c.next;})?'combined:'+id+':'+Math.min(start+20,s.posts.length):null,sortLabel:s.label};}
  var knownDates={};(seed.movies||[]).concat(seed.series||[],seed.fpSeries||[],seed.fpMovies||[]).forEach(function(p){knownDates[p.url]=p;});
  function hydrate(p){var old=knownDates[p.url]||{};['headerDate','_releaseNumber','latestEpisodeDate','_latestNumber','episodeCount'].forEach(function(k){if(p[k]===undefined)p[k]=old[k]===undefined?null:old[k];});return p;}
  function assignDates(p,d){p._datesCheckedAt=Date.now();p.headerDate=d.header?d.header.date:null;p._releaseNumber=d.header?d.header.number:null;p.latestEpisodeDate=d.latest?d.latest.date:null;p._latestNumber=d.latest?d.latest.number:null;p.episodeCount=d.episodeCount;p._episodeCheckFailed=false;knownDates[p.url]={headerDate:p.headerDate,_releaseNumber:p._releaseNumber,latestEpisodeDate:p.latestEpisodeDate,_latestNumber:p._latestNumber,episodeCount:p.episodeCount};CatalogueDates.apply(p);return p;}
  function releaseDates(posts){posts.forEach(hydrate);var queue=posts.slice(0,20).filter(function(p){return !p.headerDate||isSeries(p)&&p.episodeCount===null;}),i=0;function worker(){if(i>=queue.length)return Promise.resolve();if(window.FPWork&&FPWork.paused())return FPWork.background(worker);if(window.FPWork)FPWork.order(queue,i);var p=queue[i++];return api.dateInfo(p).then(function(d){assignDates(p,d);},function(){}).then(worker);}return Promise.all([worker(),worker(),worker()]);}
  function eligible(p){return !isSeries(p)||p.episodeCount!==0&&!p._episodeCheckFailed;}
  function mergeTitles(fp,fl){fp.forEach(hydrate);fl.forEach(hydrate);var alternatives={};fl.forEach(function(p){alternatives[titleKey(p)]=p;});fp=fp.map(function(p){var alt=alternatives[titleKey(p)];return isSeries(p)&&p.episodeCount===0&&alt&&alt.episodeCount!==0?alt:p;});var split=dedupe(fp,fl);return split.primary.concat(split.extras);}
  function prepareSlice(id,start){
    var state=states[id];
    if(!state)return Promise.reject(new Error('Choose Refresh to reload the catalogue.'));
    function available(p) {
      return !eligible(p) && state.alternates && state.alternates[p.url] || p;
    }
    state.posts=state.posts.map(available).filter(eligible);
    var candidates=state.posts.slice(start,start+20);
    var queue=candidates.filter(function(p){hydrate(p);return isSeries(p)&&p.episodeCount===null;}),i=0;
    function worker(){
      if(i>=queue.length)return Promise.resolve();
      if(window.FPWork&&FPWork.paused())return FPWork.background(worker);
      if(window.FPWork)FPWork.order(queue,i);
      var p=queue[i++];
      return api.dateInfo(p).then(function(d){assignDates(p,d);},function(){
        if(!state.stale || state.alternates && state.alternates[p.url])p._episodeCheckFailed=true;
      }).then(worker);
    }
    return Promise.all([worker(),worker(),worker()]).then(function(){
      // A matching series on the other site can still have usable episodes.
      return candidates.some(function(p){return !eligible(p);}) ? prepareSlice(id,start) : slice(id,start);
    });
  }
  api.recordDateInfo=assignDates;
  api.hasEpisodes=function(p){hydrate(p);return !isSeries(p)||p.episodeCount!==0&&!p._episodeCheckFailed;};
  function recheckEmpty(posts){var seen={},queue=posts.filter(function(p){hydrate(p);if(!isSeries(p)||p.episodeCount!==0||seen[p.url])return false;seen[p.url]=true;return true;}),i=0;function worker(){if(i>=queue.length)return Promise.resolve();if(window.FPWork&&FPWork.paused())return FPWork.background(worker);if(window.FPWork)FPWork.order(queue,i);var p=queue[i++];return api.dateInfo(p).then(function(d){assignDates(p,d);},function(){}).then(worker);}return Promise.all([worker(),worker(),worker()]);}
  function combined(type,progress,partial){var bucket=jobs,key='combined-'+type;if(jobs[key])return jobs[key];jobs[key]=Promise.all([fpIndex(type,progress).then(function(posts){if(partial){var first=posts.map(hydrate).filter(function(p){return eligible(p)&&(!isSeries(p)||p.episodeCount>0);});CatalogueDates.sort(first);partial({posts:first.slice(0,20),next:null});}return posts;}).catch(function(){return [];}),isolate(flIndex(type,progress,false),'fl-'+type)]).then(function(lists){if(partial){var early=mergeTitles(lists[0],lists[1]).filter(function(p){return eligible(p)&&(!isSeries(p)||p.episodeCount>0);});CatalogueDates.sort(early);partial({posts:early.slice(0,20),next:null});}return recheckEmpty(lists[0].concat(lists[1])).then(function(){var posts=mergeTitles(lists[0],lists[1]).filter(eligible);if(!posts.length)throw new Error('No catalogue source is reachable. Please try Refresh.');CatalogueDates.sort(posts);return releaseDates(posts).then(function(){posts=mergeTitles(lists[0],lists[1]).filter(eligible);CatalogueDates.sort(posts);snapshot(posts,type==='series'?'Recent: episode date · Older: title date':'Title date · newest first',['fp-'+type,'fl-'+type],jobs===bucket?key:null);return prepareSlice(serial,0);});});}).then(function(result){
      if(result.stale)delete bucket[key];
      return result;
    },function(e){delete bucket[key];throw e;});return jobs[key];}
  function discover(progress,partial){var failures=unavailable;return Promise.all([originalCatalogue('/explore/').then(function(data){delete failures.discover;if(partial)partial({posts:data.posts.map(hydrate).filter(function(p){return eligible(p)&&(!isSeries(p)||p.episodeCount>0);}).slice(0,20),next:null});return data;}).catch(function(){failures.discover=true;return {posts:[]};}),isolate(fpIndex('movies',progress),'fp-movies'),isolate(fpIndex('series',progress),'fp-series'),isolate(flIndex('movies',progress,false),'fl-movies'),isolate(flIndex('series',progress,false),'fl-series')]).then(function(r){var primary=r[0].posts.length?r[0].posts:interleave(r[2],r[1]);var fp=primary.map(function(p){return mergeTitles([p],r[4])[0];}),missing=dedupe(r[1].concat(r[2]),interleave(r[4].slice(0,15),r[3].slice(0,15))).extras;var posts=interleave(fp,missing);if(!posts.length)throw new Error('No catalogue source is reachable. Please try Refresh.');posts.forEach(hydrate);if(partial)partial({posts:posts.filter(function(p){return eligible(p)&&(!isSeries(p)||p.episodeCount>0);}).slice(0,20),next:null});snapshot(posts.filter(eligible),'FarsiPlex + Farsiland',['discover','fp-movies','fp-series','fl-movies','fl-series']);return prepareSlice(serial,0);});}
  function readPage(url){
    return Promise.resolve().then(function(){return fetchPage(url);}).catch(function(){
      return {posts:[],next:null,failed:true};
    });
  }
  function addSearchPost(state, post, out) {
    var id = api.permalinkKey(post.url);
    if (state.urls[id]) return;
    state.urls[id] = true;
    hydrate(post);
    var category = isSeries(post) ? 'series' : /\/movies?\//.test(post.url) ? 'movie' : '';
    if (!category) { out.push(post); return; }
    var key = category + ':' + (FPSearch.canonical(post) || post.url);
    var group = state.titles[key] || (state.titles[key] = []);
    var matches = group.filter(function (other) {
      return new URL(other.url).origin !== new URL(post.url).origin && !FPSearch.conflict(other,post);
    });
    // Ambiguous matches must remain separate. A verified alternate can replace
    // a series that has no episodes or whose detail check is unavailable.
    if (matches.length === 1 && !state.alternates[matches[0].url]) {
      state.alternates[matches[0].url] = post;
      return;
    }
    group.push(post);
    out.push(post);
  }

  async function search(path) {
    var terms = FPSearch.terms(new URL(path,api.base).searchParams.get('s'));
    if (!terms.length) throw new Error('Enter a title to search.');
    var urls, results;
    for (var i=0; i<terms.length; i++) {
      var query = '/?s=' + encodeURIComponent(terms[i]);
      urls = [api.base + query, 'https://farsiland.com' + query];
      results = await Promise.all(urls.map(readPage));
      if (results.every(function(r){return r.failed;}))
        throw new Error('Search sources are unavailable. Please try again.');
      if (results.some(function(r){return r.posts.length || r.next;})) break;
    }
    var state = snapshot([], 'Both sources'), id = serial;
    state.stale = results.some(function(r){return r.failed;});
    state.offline = false;
    state.search = true;
    state.urls = Object.create(null);
    state.titles = Object.create(null);
    state.alternates = Object.create(null);
    state.remote = results.map(function(r, index){
      var c = {seen:{}};
      advanceCursor(c,urls[index],r.next);
      r.posts.forEach(function(p){addSearchPost(state,p,state.posts);});
      return c;
    });
    var target = FPSearch.key(terms[Math.min(i,terms.length-1)]), direct = [], related = [];
    function exact(p) { return p && FPSearch.names(p).some(function(s){return FPSearch.key(s)===target;}); }
    state.posts.forEach(function(p){
      // Retain the translated name's ranking when its card was merged into the primary result.
      var list = exact(p) || exact(state.alternates[p.url]) ? direct : related;
      list.push(p);
    });
    state.posts = direct.concat(related);
    return prepareSlice(id,0);
  }
  // Later website pages are requested only after the user chooses Load more.
  // Keep the displayed prefix stable; date-sort newly found titles with the tail.
  function advanceCursor(c,page,next){
    c.seen[page]=true;
    c.next=null;
    if(!next)return;
    try{
      var from=new URL(page),to=new URL(next,page);
      to.hash='';
      if(to.origin!==from.origin||to.username||to.password||c.seen[to.href])return;
      if(from.searchParams.get('s')!==to.searchParams.get('s'))return;
      if(to.pathname.split('/page/')[0].replace(/\/$/,'')!==from.pathname.split('/page/')[0].replace(/\/$/,''))return;
      c.next=to.href;
    }catch(_){}
  }
  function remoteSlice(id,start){
    var state=states[id];
    if(!state)return Promise.reject(new Error('Choose Refresh to reload the catalogue.'));
    if(state.pending)return state.pending.then(function(){return prepareSlice(id,start);});
    function batch(round){
      var remote=state.remote.filter(function(c){return c.next;});
      if(!remote.length||state.search&&state.posts.length-start>=20)return prepareSlice(id,start);
      return Promise.all(remote.map(function(c){return readPage(c.next);})).then(function(results){
        var prefix=state.posts.slice(0,start),tail=state.posts.slice(start),seen={},failed=false;
        if(!state.search)state.posts.forEach(function(p){seen[titleKey(p)]=true;});
        results.forEach(function(r,i){
          var c=remote[i];
          if(r.failed){failed=true;return;} // Leave this provider's cursor retryable.
          advanceCursor(c,c.next,r.next);
          r.posts.forEach(function(p){
            if(state.search){addSearchPost(state,p,tail);return;}
            var key=titleKey(p);
            if(!seen[key]){seen[key]=true;tail.push(hydrate(p));}
          });
        });
        if(failed)state.stale=true;
        if(!state.search&&state.label!=='FarsiPlex + Farsiland')CatalogueDates.sort(tail);
        state.posts=prefix.concat(tail);
        // Skip duplicate pages without unbounded requests on a single key press.
        if(!failed&&round<3&&(!tail.length||state.search&&tail.length<20))return batch(round+1);
        return prepareSlice(id,start).then(function(result){
          if(!result.posts.length&&result.next)throw new Error('Cannot load more titles. Please retry.');
          return result;
        });
      });
    }
    state.pending=batch(1).finally(function(){state.pending=null;});
    return state.pending;
  }
  api.catalogue=function(path,progress,partial){var token=String(path).match(/^combined:(\d+):(\d+)$/);if(token){return remoteSlice(+token[1],+token[2]);}if(Date.now()-catalogueTime>=120000){originalRefresh();jobs={};cursors={};unavailable={};force=true;catalogueTime=Date.now();}var u;try{u=new URL(path,api.base);}catch(e){return Promise.reject(e);}if(u.hostname!=='farsiplex.com')return originalCatalogue(path,progress);if(u.searchParams.has('s'))return search(path,progress);if(u.pathname==='/movie/')return combined('movies',progress,partial);if(u.pathname==='/tvshow/')return combined('series',progress,partial);if(u.pathname==='/explore/')return discover(progress,partial);return originalCatalogue(path,progress);};
  api.refresh=function(){originalRefresh();jobs={};cursors={};unavailable={};force=true;catalogueTime=Date.now();};
  // A source's search can list a replacement that is itself missing. For
  // series only, verify an indexed alternate by exact title and premiere date.
  api.detail=function(post){return originalDetail(post).catch(function(error){
    if(error.status!==404||new URL(post.url).hostname!=='farsiplex.com'||!isSeries(post))throw error;
    var originals=(seed.fpSeries||[]).filter(function(p){return p.url===post.url;}),expected=originals[0]||post;
    var date=expected._releaseNumber;if(!Number.isFinite(date))throw error;
    var alternatives=(seed.series||[]).filter(function(p){return name(p.title)===name(expected.title)&&p._releaseNumber===date&&new URL(p.url).hostname==='farsiland.com'&&isSeries(p);});
    if(alternatives.length!==1)throw error;
    return originalDetail(alternatives[0]).then(function(p){if(name(p.title)!==name(expected.title)||p._releaseNumber!==date||!p.episodes.length)throw error;return p;});
  });};
  function mediaUrl(u){try{var x=new URL(u);return x.protocol==='https:'&&x.hostname==='pl.farsiland.buzz'&&!x.search&&!x.hash&&/^\/(?:[^/]+\/)+[^/]+\.(480|720|1080)\.mp4$/.test(x.pathname)?x.href:null;}catch(_){return null;}}
  function probe(u){return new Promise(function(resolve){var x=new XMLHttpRequest();x.open('HEAD',u,true);x.timeout=9000;x.onload=function(){resolve(x.status>=200&&x.status<300&&/^video\//i.test(x.getResponseHeader('Content-Type')||''));};x.onerror=x.ontimeout=function(){resolve(false);};x.send();});}
  function htmlDoc(s){return new DOMParser().parseFromString(s,'text/html');}
  function post(action,body){if(window.FPDiagnostics)FPDiagnostics('form-request',FPDiagnostics.route(action));return new Promise(function(resolve,reject){var x=new XMLHttpRequest();x.open('POST',action,true);x.timeout=18000;x.setRequestHeader('Content-Type','application/x-www-form-urlencoded');x.onload=function(){if(x.status>=200&&x.status<300){var d=htmlDoc(x.responseText);d._publicUrl=x.responseURL||action;if(window.FPDiagnostics)FPDiagnostics('form-response',{route:FPDiagnostics.route(d._publicUrl),status:x.status,forms:Array.prototype.filter.call(d.querySelectorAll('form'),function(f){return /^watch/.test(f.id)||!!f.querySelector('input[name=postid]');}).map(FPDiagnostics.form),challenge:/challenge-platform|cf-chl-|captcha/i.test(x.responseText)});resolve(d);}else {if(window.FPDiagnostics)FPDiagnostics('form-http-error',{status:x.status,route:FPDiagnostics.route(action)});reject(new Error('The public player is unavailable ('+x.status+').'));}};x.onerror=x.ontimeout=function(){if(window.FPDiagnostics)FPDiagnostics('form-network-error',FPDiagnostics.route(action));reject(new Error('Cannot reach the public video player. Please try again.'));};x.send(body);});}
  function currentAction(action){try{var u=new URL(action);return u.origin==='https://farsiland.buzz'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/(?:movies|seasons)\/[a-z0-9-]+\/$/i.test(u.pathname);}catch(_){return false;}}
  function publicPostId(value){return typeof value==='string'&&value.length>0&&value.length<=2048&&/^[\x21-\x7e]+$/.test(value);}
  function qualityRows(d){var out=[],seen={};Array.prototype.forEach.call(d.querySelectorAll('form'),function(f){
    var raw=f.getAttribute('action'),q=f.querySelector('input[name="q"]'),id=f.querySelector('input[name="postid"]');if(!raw||!q||!publicPostId(q.value)||!id||!publicPostId(id.value))return;
    var action;try{action=new URL(raw,d._publicUrl||api.base);}catch(_){return;}var modern=currentAction(action.href)&&/^watch(?:\d+)?$/.test(f.id),legacy=action.origin===api.base&&/^\/smart-play\/?$/.test(action.pathname)&&/^(480|720|1080)$/.test(q.value)&&/^\d+$/.test(id.value),label=/^(360|480|720|1080|2160)$/.test(q.value)?q.value:null;
    if(!modern&&!legacy)return;
    // Current forms may carry opaque public values. The visible quality button
    // supplies the label; forward the published fields without decoding them.
    if(modern&&!label){var labels=[];Array.prototype.forEach.call(d.querySelectorAll('a[title][onclick],button[onclick]'),function(b){var value=(b.getAttribute('title')||b.textContent||'').trim().replace(/p$/i,''),click=b.getAttribute('onclick')||'';if(/^(360|480|720|1080|2160)$/.test(value)&&(click.indexOf("getElementById('"+f.id+"')")>=0||click.indexOf('getElementById("'+f.id+'")')>=0)&&labels.indexOf(value)<0)labels.push(value);});if(labels.length===1)label=labels[0];}
    if(!label||seen[label])return;seen[label]=true;out.push({url:{provider:modern?'farsiland-current':'farsiland-form',action:action.href,body:'q='+encodeURIComponent(q.value)+'&postid='+encodeURIComponent(id.value)},label:label+'p',server:'Farsiland · public player'});
  });out.sort(function(a,b){return parseInt(b.label,10)-parseInt(a.label,10);});return out;}
  function publicQualities(watch){if(!/^https:\/\/farsiland\.buzz\/redirect\.php\?id=[a-f0-9]+$/i.test(watch.action||''))return Promise.reject(new Error('No supported public player is listed.'));
    var seen={};function visit(action,body,depth){var key=action+'|'+body;if(depth>3||seen[key])return Promise.reject(new Error('Farsiland returned a repeated player step.'));seen[key]=true;
      return post(action,body).then(function(d){var rows=qualityRows(d);if(rows.length){
        if(watch.movie)rows.forEach(function(row){
          if(row.url.provider==='farsiland-current'){
            row.url.movie=watch.movie;
            row.url.quality=row.label;
          }
        });
        return rows;
      }
        var steps=[];Array.prototype.forEach.call(d.querySelectorAll('form'),function(f){if(!/^watch(?:\d+)?$/.test(f.id))return;var raw=f.getAttribute('action');if(!raw)return;var u;try{u=new URL(raw,d._publicUrl||action);}catch(_){return;}
          var legacy=/^https:\/\/farsiplex\.com\/season\/\?id=[a-f0-9]+$/i.test(u.href),root=u.origin==='https://farsiland.buzz'&&!u.username&&!u.password&&u.pathname==='/'&&!u.hash&&Array.from(u.searchParams.keys()).every(function(k){return k==='id'||k==='postid';});if(!legacy&&!root)return;
          var fields=Array.prototype.slice.call(f.querySelectorAll('input[type="hidden"],input[name="postid"],input[name="id"]')).filter(function(i){return /^(postid|id)$/.test(i.name)&&i.value!=='';}),names={};if(!fields.length||fields.length>2||fields.some(function(i){if(names[i.name]||!publicPostId(i.value))return true;names[i.name]=true;return legacy&&!/^\d+$/.test(i.value);}))return;
          steps.push({action:u.href,body:fields.map(function(i){return encodeURIComponent(i.name)+'='+encodeURIComponent(i.value);}).join('&')});
        });
        if(steps.length!==1)throw new Error('Farsiland’s public player format has changed.');return visit(steps[0].action,steps[0].body,depth+1);
      });
    }return visit(watch.action,'id=',0);
  }
  function currentMedia(d){var list=[];if(window.FPDiagnostics)FPDiagnostics('player-shape',{route:FPDiagnostics.route(d._publicUrl||''),jw:Array.prototype.some.call(d.querySelectorAll('script'),function(s){return /jwplayer\(/.test(s.textContent);}),fp:Array.prototype.some.call(d.querySelectorAll('script'),function(s){return /var\s+FP\s*=/.test(s.textContent);}),video:!!d.querySelector('video source[src],video[src]')});function add(value){try{var u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password&&['pl.farsiland.buzz','pl.farsiplex.buzz'].indexOf(u.hostname)>=0&&/\.mp4$/i.test(u.pathname)&&list.indexOf(u.href)<0)list.push(u.href);}catch(_){} }
    Array.prototype.forEach.call(d.querySelectorAll('script'),function(script){var code=script.textContent;if(!/jwplayer\(\s*['"]player['"]\s*\)\.setup\(|videojs\(\s*['"]content_video['"]\s*,/.test(code))return;var sources=code.match(/\bsources\s*:\s*\[([\s\S]*?)\]/);if(!sources)return;var match,re=/\b(?:file|src)\s*:\s*(['"])(https:\/\/[^'"\r\n]+)\1/g;while((match=re.exec(sources[1])))add(match[2].replace(/\\\//g,'/'));});
    if(!list.length)throw new Error('Farsiland did not provide a usable video link for this quality.');return list;
  }
  api.sources=function(watch){if(!watch||watch.provider!=='farsiland')return originalSources(watch);if(watch.action)return publicQualities(watch);var base=mediaUrl(watch.media);if(!base)return Promise.reject(new Error('No supported public video link is listed for this title.'));return Promise.all(['1080','720','480'].map(function(q){var u=base.replace(/\.(480|720|1080)\.mp4$/,'.'+q+'.mp4');return probe(u).then(function(ok){return ok?{url:u,label:q+'p',server:'Farsiland'}:null;});})).then(function(rows){rows=rows.filter(Boolean);if(!rows.length)throw new Error('Farsiland’s public video server is unavailable for this title.');return rows;});};
  // Some Farsiland JW pages publish single letters in place of file URLs.
  // The matching movie's public player directory also lists Farsiland mirrors.
  // Keep only that host and the requested quality. Never switch the active title.
  async function movieMirror(embed){
    var movie=embed.movie;
    if(!window.TitleProviders || !movie || !/^https:\/\/farsiland\.com\/movies\//.test(movie.url))
      throw new Error('No verified Farsiland movie is available.');
    var entry=await TitleProviders.select(movie,'FarsiPlex');
    if(!entry.watch || !entry.watch.id)throw new Error('No matching movie listing.');
    var sources=await originalSources(entry.watch);
    var matches=sources.filter(function(s){return s.label===embed.quality;});
    if(matches.length!==1)throw new Error('No unique matching quality.');
    var links=await originalResolve(matches[0].url);
    var mirrors=links.filter(function(link){
      var u=new URL(link);
      return u.origin==='https://pl.farsiland.buzz' && !u.username && !u.password &&
        /\.mp4$/i.test(u.pathname);
    });
    if(!mirrors.length)throw new Error('No Farsiland mirror for this quality.');
    return mirrors;
  }
  api.resolve=function(embed){
    if(embed&&embed.provider==='farsiland-current'){
      var params=new URLSearchParams(embed.body||''),keys=Array.from(params.keys());if(!currentAction(embed.action)||keys.length!==2||keys[0]!=='q'||keys[1]!=='postid'||!publicPostId(params.get('q'))||!publicPostId(params.get('postid')))return Promise.reject(new Error('Unsupported public player request.'));
      return post(embed.action,embed.body).then(function(d){
        try{return currentMedia(d);}
        catch(error){
          if(!embed.movie || !Array.prototype.some.call(d.scripts,function(script){
            return /jwplayer\(/.test(script.textContent) &&
              /\bfile\s*:\s*['"][a-z]['"]/i.test(script.textContent);
          }))throw error;
          return movieMirror(embed).catch(function(){throw error;});
        }
      });
    }
    if(embed&&embed.provider==='farsiland-form'){if(!/^https:\/\/farsiplex\.com\/smart-play\/?$/.test(embed.action)||!/^q=(480|720|1080)&postid=\d+$/.test(embed.body))return Promise.reject(new Error('Unsupported public player request.'));return post(embed.action,embed.body).then(function(d){var list=[];Array.prototype.forEach.call(d.querySelectorAll('script'),function(s){var m=s.textContent.match(/var\s+FP\s*=\s*\{\s*src:\s*(\[[\s\S]*?\])/);if(!m)return;try{var values=JSON.parse(m[1]);values.forEach(function(u){var x=new URL(u);if(x.protocol==='https:'&&list.indexOf(u)<0)list.push(u);});}catch(_){}});if(!list.length)throw new Error('The public player did not return a video link.');return list;});}
    var u=typeof embed==='string'&&mediaUrl(embed);if(u)return Promise.resolve([u]);return originalResolve(embed);
  };
})();
