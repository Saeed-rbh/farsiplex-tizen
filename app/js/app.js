(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, el = function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  var cur = null, screen = null, stack = [], sequence = 0, menuIndex = 0, modalBack = null, modalMemory = null, deferredList = null, pendingPlayback = null, noteTimer = null, searchText = '', keyboardLang = 'en', episodeFlow = null;
  var menus = [['Discover','⌂','/explore/'],['Movies','▣','/movie/'],['TV Shows','▤','/tvshow/'],['Continue','◷','continue'],['Search','⌕','search'],['Saved','♡','saved']];
  var nextTimer=null,nextToken=0,autoplayChoice=null,providerRequest=0,backdropTimer=null,backdropVersion=0,backdropArt=null;
  function cancelNext(){clearInterval(nextTimer);nextTimer=null;nextToken++;}
  function autoplayEnabled(){if(autoplayChoice!==null)return autoplayChoice;try{return localStorage.getItem('farsiplex.autoplay-next')!=='false';}catch(_){return true;}}
  function setAutoplay(value){autoplayChoice=value;try{localStorage.setItem('farsiplex.autoplay-next',value?'true':'false');}catch(_){}}
  function note(s) { $('notice').textContent = s; $('notice').classList.add('show'); clearTimeout(noteTimer); noteTimer = setTimeout(function () { $('notice').classList.remove('show'); }, 6000); }
  var loadingToken=0,recentCatalogue=[],bootStarted=0,splashDone=false;
  function loading(message) { var token=++loadingToken,loader=$('app-loading');loader.classList.remove('catalogue-loading','splash-mode');if(!bootStarted){bootStarted=Date.now();loader.classList.add('splash-mode');}else if(!splashDone)loader.classList.add('splash-mode');else if(/Loading titles/i.test(message||''))loader.classList.add('catalogue-loading');$('app-loading-text').textContent=message||'Loading…';$('app-loading-caption').textContent='';loader.classList.remove('hidden');$('view').setAttribute('aria-busy','true');return token; }
  function loaded(token) { if(token!==undefined&&token!==loadingToken)return;loadingToken++;var loader=$('app-loading');if(bootStarted&&!splashDone&&!loader.classList.contains('hidden')){splashDone=true;var copy=loader.cloneNode(true);copy.removeAttribute('id');copy.removeAttribute('role');copy.setAttribute('aria-hidden','true');copy.className='splash-exit';Array.prototype.forEach.call(copy.querySelectorAll('[id]'),function(e){e.removeAttribute('id');});document.body.appendChild(copy);requestAnimationFrame(function(){copy.classList.add('out');});setTimeout(function(){copy.remove();},240);}loader.classList.add('hidden');$('view').setAttribute('aria-busy','false'); }
  function pageTitle(post) { return kind(post)==='Series'?'TV Shows':'Movies'; }
  function button(label, fn, cls) { var b = el('button', cls || '', label); b.onclick = fn; return b; }
  function candidates() { var root = !$('modal').classList.contains('hidden') ? $('modal') : document.body; return Array.prototype.filter.call(root.querySelectorAll('button,input'), function (e) { return !e.disabled && e.offsetWidth && e.offsetHeight && getComputedStyle(e).visibility !== 'hidden' && !e.closest('#player'); }); }
  function updatePosition(card){
    var row=card.closest('.home-row,.related-row'),items=card.parentElement.children;
    var index=row?Array.prototype.indexOf.call(items,card):card._index;
    var total=row?items.length:screen.posts.length;
    $('position').textContent=(index+1)+' / '+total;
    if(screen.kind==='list'){
      screen.focusGroup=card.dataset.grid;
      screen.focusUrl=card._post.url;
      screen.index=card._index;
      if(card.dataset.grid==='continue')screen.continueIndex=card._index;
    }
  }
  function focus(e) { if (!e || !document.body.contains(e) || !e.offsetWidth || e.disabled) return;
    var same=cur===e,horizontal=e.closest('.home-row,.related-row'),vertical=e.parentElement;
    while(vertical&&vertical!==document.body&&!vertical.classList.contains('grid-scroll')&&!vertical.classList.contains('details')&&!vertical.classList.contains('modal-box'))vertical=vertical.parentElement;
    var r=!same&&vertical&&vertical!==document.body?e.getBoundingClientRect():null,v=r?vertical.getBoundingClientRect():null,left=horizontal?horizontal.scrollLeft:0;if(horizontal){var safe=28,start=e.offsetLeft+(e.parentElement.classList.contains('scroll-track')?e.parentElement.offsetLeft:0),end=start+e.offsetWidth;if(start-safe<left)left=Math.max(0,start-safe);else if(end+safe>left+horizontal.clientWidth)left=end+safe-horizontal.clientWidth;}
    if(cur!==e){if(cur)cur.classList.remove('focus');cur=e;e.classList.add('focus');try{e.focus({preventScroll:true});}catch(_){}}
    if(horizontal&&!same){if(window.TVGlass)TVGlass.scroll(horizontal,left);else horizontal.scrollLeft=left;}
    if(r){var top=vertical.scrollTop;if(r.bottom>v.bottom-16)top+=r.bottom-v.bottom+16;else if(r.top<v.top+16)top-=v.top+16-r.top;if(top!==vertical.scrollTop){if(window.TVGlass)TVGlass.scrollY(vertical,top);else vertical.scrollTop=top;}}
    var section=e.closest('.home-section'),oldSection=$('view').querySelector('.home-section.is-active');if(oldSection&&oldSection!==section)oldSection.classList.remove('is-active');if(section){section.classList.add('is-active');section._focusIndex=Array.prototype.indexOf.call(e.parentElement.children,e);}
    if(window.FPImages)FPImages.focus(e);
    if(screen&&e._post){updatePosition(e);if(window.FPWork){var items=e.parentElement.children,at=Array.prototype.indexOf.call(items,e),near=[];for(var n=Math.max(0,at-2);n<=Math.min(items.length-1,at+2);n++)if(items[n]._post)near.push(items[n]._post);FPWork.prioritize(e._post,near);}if(screen.kind==='list')backdrop(e._post);}else{if(screen&&screen.kind==='detail')$('position').textContent='';var hero=e.closest('.home-hero');if(hero&&hero._post){if(window.FPWork)FPWork.prioritize(hero._post,screen&&screen.posts.slice(0,4));backdrop(hero._post);}}
  }
  function backdrop(p,immediate) { var art=p&&(p.backdrop||p.detailImage||p.image)||'';if(!immediate&&art===backdropArt)return;backdropArt=art;var my=++backdropVersion;clearTimeout(backdropTimer);function apply(){if(my!==backdropVersion||document.hidden||TVPlayer.open)return;var value=art?'url('+JSON.stringify(art)+')':'';if($('backdrop').style.backgroundImage!==value){var stage=$('backdrop'),old=stage.style.backgroundImage;if(old&&window.TVGlass)TVGlass.backdropOut(stage,old);stage.style.backgroundImage=value;if(window.FPPerf)FPPerf.backdropChanges++;}}if(immediate)apply();else backdropTimer=setTimeout(apply,180); }

  function kind(p) { return /\/episodes?\//.test(p.url)?'Episode':/\/tvshows?\//.test(p.url)?'Series':'Movie'; }
  function selectedMenu() { return $('nav').children[menuIndex]; }
  function remember() { if (!screen) return; var sc = $('view').querySelector('.grid-scroll,.details'); screen.scroll = sc ? sc.scrollTop : 0; if(screen.home&&cur)screen.homeFocus=!!cur.closest('.home-hero');if(screen.kind==='detail'&&cur)screen.buttonIndex=Array.prototype.indexOf.call($('view').querySelectorAll('button'),cur); }
  function push() { remember(); if (screen) stack.push(screen); }
  function resetView(title) { pendingPlayback=null;deferredList=null;clearTimeout(backdropTimer);backdropVersion++;backdropArt=null;cancelNext();document.body.classList.remove('detail-screen','home-screen');episodeFlow=null;sequence++;loaded();clearTimeout(noteTimer);$('notice').classList.remove('show'); if(cur)cur.classList.remove('focus'); cur = null; $('view').innerHTML = ''; $('tools').innerHTML = ''; $('heading').textContent = /^Search: /.test(title)?'Search':title; $('position').textContent=''; $('backdrop').style.backgroundImage = ''; $('hint').textContent = 'Arrows to browse · OK to open · Back to return'; return sequence; }
  function error(message, retry) { loaded(); $('view').innerHTML = ''; var d = el('div','empty',message); var b = button('Retry',retry,'action'); d.appendChild(el('br')); d.appendChild(b); $('view').appendChild(d); focus(b); }
  function image(p, cls) { var box = el('div',cls || 'poster'); box.appendChild(el('div','fallback',p.title)); if (p.image) { var im = el('img'); im.alt = '';if(window.FPImages)FPImages.attach(im,p,cls);else im.src=p.image; im.onerror = function () { if(p.detailImage && im.src!==p.detailImage){im.src=p.detailImage;}else{im.remove();} }; box.appendChild(im); } return box; }

  function watchedBadge(card,post){if(!WatchHistory.isWatched(post.url))return;var box=card.querySelector('.episode-thumb,.poster');if(box)box.appendChild(el('span','watched-badge','✓ Watched'));card.setAttribute('aria-label',post.title+', watched');}
  function episodeCard(ep,i,activate){var b=button('',function(){activate(b);},'episode');b.setAttribute('aria-label',ep.title);b.dataset.grid='episodes';b.dataset.index=i;var thumb=image(ep,'episode-thumb');thumb.appendChild(el('span','episode-play','▶'));b.appendChild(thumb);var title=el('span','episode-title',ep.title);title.setAttribute('dir','auto');b.appendChild(title);var number=(ep.sub||'').match(/(\d+)\s*-\s*(\d+)/);b.appendChild(el('small','episode-meta',number?'Season '+number[1]+' · Episode '+number[2]:ep.sub||'Episode '+(i+1)));var progress=WatchHistory.get(ep.url);if(progress){var track=el('span','watch-progress'),fill=el('span');fill.style.width=(progress.duration?Math.min(100,progress.position/progress.duration*100):0)+'%';track.appendChild(fill);thumb.appendChild(track);b.appendChild(el('small','episode-remaining',remaining(progress)));}watchedBadge(b,ep);return b;}
  function remaining(p){return p.duration>p.position?Math.ceil((p.duration-p.position)/60)+' min left':'Resume '+WatchHistory.time(p.position);}
  function seasonTabs(episodes,value,change){var seasons=TVUI.seasons(episodes),bar=el('div','season-tabs');if(seasons.length<2)return bar;[0].concat(seasons).forEach(function(n){var b=button(n?'Season '+n:'All episodes',function(){change(n);},'season-tab'+(value===n?' selected':''));b.dataset.season=n;bar.appendChild(b);});return bar;}
  function seriesStart(p){var progress=WatchHistory.continueList(),known={};p.episodes.forEach(function(ep){known[FP.permalinkKey(ep.url)]=ep;});for(var i=0;i<progress.length;i++){var ep=known[FP.permalinkKey(progress[i].url)];if(ep)return{episode:ep,progress:progress[i]};}var ordered=p.episodes.slice().reverse();return{episode:ordered.find(function(ep){return !WatchHistory.isWatched(ep.url);})||ordered[0],progress:null};}
  function continueArt(card,p){card.classList.add('continue-tile');if(p.backdrop&&p.backdrop!==p.image){if(card._continueImage===p.backdrop)return;card._continueImage=p.backdrop;card.classList.add('landscape-art');var im=card.querySelector('.poster img');if(im){im.remove();var art=image({url:p.url,title:p.title,image:p.backdrop});im=art.querySelector('img');if(im)card.querySelector('.poster').appendChild(im);}}}
  function drawHome(s){s.home=true;resetView(s.title);document.body.classList.add('home-screen');screen=s;recentCatalogue=s.posts;var scroll=el('div','grid-scroll home-scroll');$('view').appendChild(scroll);
    function row(title,posts,group){if(!posts.length)return;var section=el('section','home-section'+(group==='following'?' following-section':''));section.dataset.homeGroup=group||title.toLowerCase().replace(/\s/g,'');section.appendChild(el('h3','home-row-title',title));var strip=el('div','home-row'),track=el('div','scroll-track');strip.appendChild(track);posts.forEach(function(p,i){var index=group==='continue'||group==='following'?i:s.posts.indexOf(p),card=tile(p,index);if(group==='continue'){continueArt(card,p);card.dataset.grid='continue';}if(group==='following')card.dataset.grid='following';track.appendChild(card);});section.appendChild(strip);scroll.appendChild(section);}
    row('Continue watching',WatchHistory.continueList().slice(0,10),'continue');row('New episodes · Following',TVExperience.newEpisodes(),'following');row('TV Shows',s.posts.filter(function(p){return kind(p)==='Series';}));row('Movies',s.posts.filter(function(p){return kind(p)==='Movie';}));row('Latest episodes',s.posts.filter(function(p){return kind(p)==='Episode';}),'episodes');
    var reload=button('Refresh',function(){FP.refresh();loadList('/explore/','Discover',false);},'action');$('tools').appendChild(reload);bindPaging(scroll,s);if(!scroll.querySelector('.home-section'))scroll.appendChild(el('div','empty','No titles found. Choose Refresh to try again.'));
    scroll.scrollTop=s.scroll||0;
    var group=s.focusGroup||'catalogue',cards=scroll.querySelectorAll('[data-grid="'+group+'"]');
    var card=Array.prototype.find.call(cards,function(b){return b._post.url===s.focusUrl;})||
      scroll.querySelector('[data-grid="'+group+'"][data-index="'+(s.index||0)+'"]')||cards[cards.length-1];
    focus((s.index>0||s.focusGroup?card:null)||scroll.querySelector('.home-row button')||reload);
    updateSeriesDates(s);refreshFollowing(s);
  }
  function refreshFollowing(s){
    TVExperience.checkFollowing(function(){
      if(screen!==s||TVPlayer.open||document.hidden||!s.home)return;
      var scroll=$('view').querySelector('.home-scroll'),following=scroll.querySelector('.following-section');
      if(following&&cur&&following.contains(cur))return;
      var active=cur&&scroll.contains(cur)?cur:null,before=active&&active.getBoundingClientRect().top;
      var row=syncHomeSection(scroll,'following','New episodes · Following',TVExperience.newEpisodes(),s.posts);
      if(row){
        var resume=scroll.querySelector('[data-home-group="continue"]');
        var first=resume?resume.nextElementSibling:scroll.firstElementChild;
        if(first!==row)scroll.insertBefore(row,first);
        var empty=scroll.querySelector('.empty');if(empty)empty.remove();
      }
      if(active)scroll.scrollTop+=active.getBoundingClientRect().top-before;
    });
  }

  function offerNext(post,preferred){if(kind(post)!=='Episode')return;cancelNext();var my=sequence,request=nextToken;note('Episode finished · Checking the next episode…');FP.nextEpisode(post).then(function(next){if(my!==sequence||request!==nextToken||TVPlayer.open||document.hidden)return;if(!next){note('Episode finished · No next episode listed.');return;}$('notice').classList.remove('show');
    function playNext(automatic){closeModal(true);if(automatic)openEpisode(next,{autoplay:true,preferred:preferred});else openEpisode(next,{forceChoice:true});}
    modal('Episode finished',post.title,[{label:'Next episode: '+next.title,sub:'Preparing next episode…',fn:function(){playNext(autoplayEnabled());}},{label:'Autoplay: '+(autoplayEnabled()?'On':'Off'),fn:function(){setAutoplay(!autoplayEnabled());$('modal').querySelectorAll('.choice')[1].firstChild.textContent='Autoplay: '+(autoplayEnabled()?'On':'Off');arm();}}],null,'Back to list');
    var caption=$('modal').querySelector('.choice small');
    function arm(){cancelNext();if(!autoplayEnabled()){caption.textContent='Autoplay off · Choose video quality';return;}var seconds=5,token=nextToken;caption.textContent='Starts in '+seconds+' seconds';nextTimer=setInterval(function(){if(token!==nextToken||my!==sequence||document.hidden){cancelNext();return;}seconds--;if(seconds<=0){playNext(true);return;}caption.textContent='Starts in '+seconds+' seconds';},1000);}
    arm();
  }).catch(function(){if(my===sequence&&request===nextToken&&!document.hidden)note('Episode watched. Open the series to choose another episode.');});}

  function tile(p,i) { var b = button('',function () { focus(b);detail(b._post,true,kind(b._post)==='Episode'); },'tile'); b.setAttribute('aria-label',p.title); b._post = p;b._fpStamp=cardStamp(p);b._fpImageKey=JSON.stringify([p.image,p.imageVariants]);if(kind(p)==='Episode')b.classList.add('episode-tile'); b._index = i; b.dataset.grid = 'catalogue'; b.dataset.index = i; b.appendChild(image(p)); b.firstChild.appendChild(el('span','type-badge',kind(p)));if(p.url.indexOf('https://farsiland.com/')===0)b.firstChild.appendChild(el('span','source-badge','Farsiland')); if (p.rating) b.firstChild.appendChild(el('span','rating','★ '+p.rating)); b.appendChild(el('div','caption',p.seriesUrl&&p.seriesTitle&&p.seriesTitle!=='Series'?p.seriesTitle:p.title)); b.appendChild(el('div','subcaption',p.sub || (p.url.indexOf('/episode/') >= 0 ? 'Episode' : p.url.indexOf('/tvshow/') >= 0 ? 'Series' : 'Movie'))); var progress=WatchHistory.get(p.url);if(progress){var track=el('span','watch-progress'),fill=el('span');fill.style.width=(progress.duration?Math.min(100,progress.position/progress.duration*100):0)+'%';track.appendChild(fill);b.firstChild.appendChild(track);b.querySelector('.subcaption').textContent=(p.seriesUrl?p.title+' · ':'')+remaining(progress); }watchedBadge(b,p);return b; }

  function updateSeriesDates(s){
    var my=sequence,pass=s._datePass=(s._datePass||0)+1,queue=s.posts.slice(s.dateCheckStart||0).filter(function(p){return kind(p)==='Series'&&(!p._datesCheckedAt||Date.now()-p._datesCheckedAt>=120000);}),index=0;
    function current(){return sequence===my&&screen===s&&s._datePass===pass;}
    queue.sort(function(a,b){return window.FPWork?FPWork.priority(a.url)-FPWork.priority(b.url):0;});
    function next(){
      if(!current()||index>=queue.length)return;
      if(window.FPWork&&FPWork.paused()){FPWork.background(next);return;}
      if(window.FPWork)FPWork.order(queue,index);var p=queue[index++];
      FP.dateInfo(p).then(function(d){
        function commit(){
          p._datesCheckedAt=Date.now();p.headerDate=d.header?d.header.date:null;p._releaseNumber=d.header?d.header.number:null;p.latestEpisodeDate=d.latest?d.latest.date:null;p._latestNumber=d.latest?d.latest.number:null;
          if(FP.recordDateInfo)FP.recordDateInfo(p,d);else CatalogueDates.apply(p);
          if(!current())return;
          if(d.episodeCount===0){s.posts=s.posts.filter(function(x){return x.url!==p.url;});if(!patchList(s,{posts:s.posts,next:s.next,sortLabel:s.sortLabel},s.refreshing))drawList(s);return;}
          var hero=$('view').querySelector('.home-hero');if(hero&&hero.dataset.url===p.url)hero.querySelector('.detail-meta').textContent=p.headerDate||p.sub||'TV Show';
          Array.prototype.forEach.call($('view').querySelectorAll('.tile'),function(card){if(card._post===p&&!WatchHistory.get(p.url)){var text=card.querySelector('.subcaption');if(text.textContent!==p.sub)text.textContent=p.sub;}});
        }
        if(window.FPWork&&FPWork.paused())return FPWork.background(commit);return commit();
      },function(){}).then(next);
    }
    for(var i=0;i<Math.min(3,queue.length);i++)next();
  }

  function drawList(s) {
    // Redrawing invalidates the previous view's request and loading indicator.
    s._morePending=false;
    if(s.resume)s.posts=WatchHistory.continueList();if(s.saved)s.posts=savedItems();if(s.path==='/explore/'){drawHome(s);return;}recentCatalogue=s.posts;
    resetView(s.title); screen = s; var scroll = el('div','grid-scroll'), episodeMode=s.posts.length&&s.posts.every(function(p){return kind(p)==='Episode';}), grid = el('div',s.resume?'grid resume-grid':episodeMode?'grid episode-grid':'grid'); if(s.path==='/explore/'){var unfinished=WatchHistory.list().slice(0,6);if(unfinished.length){var section=el('section','continue-section');section.appendChild(el('h3','continue-heading','Continue watching'));var row=el('div','continue-row');unfinished.forEach(function(p,i){var card=tile(p,i);continueArt(card,p);card.dataset.grid='continue';row.appendChild(card);});section.appendChild(row);scroll.appendChild(section);scroll.appendChild(el('h3','browse-heading','Discover'));}}scroll.appendChild(grid); $('view').appendChild(scroll);
    s.posts.forEach(function (p,i) {if(kind(p)==='Series')CatalogueDates.apply(p);var card=tile(p,i);if(s.resume)continueArt(card,p);grid.appendChild(card); });
    var reload = button('Refresh',function () { if (s.path) {if(FP.refresh)FP.refresh();loadList(s.path,s.title,false);} else if(s.resume)continueWatching();else saved(); }); $('tools').appendChild(reload);
    bindPaging(scroll,s);
    if (!s.posts.length) { grid.appendChild(el('div','empty',s.resume?'Your unfinished movies and episodes will appear here.':s.path ? 'No titles found. Try another search or category.' : 'No saved titles yet. Open a title and choose Save.')); focus(reload); }
    else { scroll.scrollTop = s.scroll || 0; var resumeCards=scroll.querySelectorAll('[data-grid="continue"]'),returnFocus=s.focusGroup==='continue'?resumeCards[Math.min(s.continueIndex||0,resumeCards.length-1)]:null;focus(returnFocus||grid.children[Math.min(s.index || 0,s.posts.length-1)]); }updateSeriesDates(s);
  }
  function cardStamp(p){var progress=WatchHistory.get(p.url);return JSON.stringify([p.title,p.image,p.imageVariants,p.sub,p.rating,p.seriesTitle,progress&&progress.position,progress&&progress.duration,WatchHistory.isWatched(p.url)]);}
  function syncTile(card,p,index){
    var stamp=cardStamp(p),oldImage=card._fpImageKey;card._post=p;card._index=index;card.dataset.index=index;
    if(card._fpStamp===stamp){if(window.FPPerf)FPPerf.cardsReused++;return;}
    card._fpStamp=stamp;card._fpImageKey=JSON.stringify([p.image,p.imageVariants]);card.setAttribute('aria-label',p.title);
    card.querySelector('.caption').textContent=p.seriesUrl&&p.seriesTitle&&p.seriesTitle!=='Series'?p.seriesTitle:p.title;
    var progress=WatchHistory.get(p.url),poster=card.querySelector('.poster'),sub=card.querySelector('.subcaption');sub.textContent=progress?(p.seriesUrl?p.title+' · ':'')+remaining(progress):p.sub||kind(p);
    var fallback=poster.querySelector('.fallback');if(fallback)fallback.textContent=p.title;
    if(oldImage!==card._fpImageKey){var im=poster.querySelector('img');if(im)im.remove();var art=image(p);im=art.querySelector('img');if(im)poster.appendChild(im);}
    var badge=poster.querySelector('.rating');if(p.rating){if(!badge){badge=el('span','rating');poster.appendChild(badge);}badge.textContent='★ '+p.rating;}else if(badge)badge.remove();
    var track=poster.querySelector('.watch-progress');if(progress){if(!track){track=el('span','watch-progress');track.appendChild(el('span'));poster.appendChild(track);}track.firstChild.style.width=(progress.duration?Math.min(100,progress.position/progress.duration*100):0)+'%';}else if(track)track.remove();
    var watched=poster.querySelector('.watched-badge');if(WatchHistory.isWatched(p.url)){if(!watched)watchedBadge(card,p);else card.setAttribute('aria-label',p.title+', watched');}else if(watched)watched.remove();
  }
  function syncTiles(container,posts,group,all){
    var old={};Array.prototype.forEach.call(container.children,function(card){if(card._post)old[card._post.url]=card;});
    posts.forEach(function(p,i){var index=group==='continue'||group==='following'?i:all.indexOf(p),card=old[p.url];if(card){delete old[p.url];syncTile(card,p,index);}else card=tile(p,index);card.dataset.grid=group==='continue'||group==='following'?group:'catalogue';card.classList.toggle('continue-tile',group==='continue');if(group==='continue')continueArt(card,p);if(container.children[i]!==card)container.insertBefore(card,container.children[i]||null);});
    Object.keys(old).forEach(function(key){old[key].remove();});
  }
  function syncHomeSection(scroll,key,title,posts,all){
    var section=scroll.querySelector('[data-home-group="'+key+'"]');if(!posts.length){if(section)section.remove();return null;}
    if(!section){section=el('section','home-section'+(key==='following'?' following-section':''));section.dataset.homeGroup=key;section.appendChild(el('h3','home-row-title',title));section.appendChild(el('div','home-row'));scroll.appendChild(section);}
    var strip=section.querySelector('.home-row'),track=strip.querySelector('.scroll-track');if(!track){track=el('div','scroll-track');strip.appendChild(track);}syncTiles(track,posts,key,all);return section;
  }
  function patchList(s,data,partial){
    var scroll=$('view').querySelector('.grid-scroll');if(!scroll||screen!==s||s.kind!=='list')return false;
    var episodeMode=data.posts.length&&data.posts.every(function(p){return kind(p)==='Episode';}),grid=scroll.querySelector('.grid');if(!s.home&&grid&&grid.classList.contains('episode-grid')!==!!episodeMode)return false;
    var current=cur,oldIndex=current&&current._index||0,top=scroll.scrollTop;
    s.posts=data.posts;s.next=data.next||null;s.sortLabel=data.sortLabel;s.refreshing=!!partial;recentCatalogue=s.posts;
    if(s.home){
      var homeEmpty=scroll.querySelector('.empty');if(homeEmpty)homeEmpty.remove();
      var groups=[['continue','Continue watching',WatchHistory.continueList().slice(0,10)],['following','New episodes · Following',TVExperience.newEpisodes()],['tvshows','TV Shows',s.posts.filter(function(p){return kind(p)==='Series';})],['movies','Movies',s.posts.filter(function(p){return kind(p)==='Movie';})],['episodes','Latest episodes',s.posts.filter(function(p){return kind(p)==='Episode';})]],previous=null;
      groups.forEach(function(g){var section=syncHomeSection(scroll,g[0],g[1],g[2],s.posts);if(section){if(previous&&previous.nextElementSibling!==section)scroll.insertBefore(section,previous.nextSibling);else if(!previous&&scroll.firstElementChild!==section)scroll.insertBefore(section,scroll.firstChild);previous=section;}});if(!scroll.querySelector('.home-section'))scroll.appendChild(el('div','empty','No titles found. Choose Refresh to try again.'));
    }else if(grid){var empty=grid.querySelector('.empty');if(empty)empty.remove();syncTiles(grid,s.posts,'catalogue',s.posts);if(s.resume)Array.prototype.forEach.call(grid.children,function(card){continueArt(card,card._post);});if(!s.posts.length)grid.appendChild(el('div','empty',s.path?'No titles found. Try another search or category.':'No saved titles yet. Open a title and choose Save.'));}
    bindPaging(scroll,s);
    loaded();scroll.scrollTop=top;
    if(current&&!document.body.contains(current))focus(scroll.querySelectorAll('.tile')[Math.min(oldIndex,s.posts.length-1)]||$('tools').querySelector('button'));else if(current&&current._post)updatePosition(current);
    if(window.FPImages)FPImages.sweep();if(window.FPPerf)FPPerf.viewsPatched++;updateSeriesDates(s);return true;
  }
  function restoreList(s){
    drawList(s);
    if(s.refreshing&&s.path)loadList(s.path,s.title,false,s);
  }
  function loadList(path,title,add,resuming) {
    if(add)push();
    var my=resuming?sequence:resetView(title),cached=resuming||TVExperience.cached(path),shown=!!resuming;if(!cached&&path==='/explore/'&&WatchHistory.continueList().length)cached={posts:[],stale:true,next:null};if(!resuming)screen={kind:'loading',title:title,path:path};
    var staleHint=path.indexOf('/?s=')===0?'One search source unavailable · Refresh to retry':'Some sources unavailable · Showing available and saved titles · Refresh to retry';
    function display(data,partial){if(TVPlayer.open||document.hidden){if(window.FPWork)FPWork.background(function(){if(my===sequence)display(data,partial);});return;}if(!$('modal').classList.contains('hidden')){
        deferredList=function(){if(my===sequence)display(data,partial);};
        return;
      }
      var old=screen&&screen.kind==='list'?screen:null,focused=cur&&cur._post&&cur._post.url,nav=cur&&cur.parentElement===$('nav');if(old)remember();if(old&&patchList(old,data,partial)){shown=true;my=sequence;if(partial)$('hint').textContent='Updating titles… · Arrows to browse';else $('hint').textContent=data.stale?staleHint:'Arrows to browse · OK to open · Back to return';return;}drawList({kind:'list',path:path,title:title,posts:data.posts,next:data.next||null,sortLabel:data.sortLabel,refreshing:!!partial,index:old?Math.max(0,data.posts.findIndex(function(p){return p.url===focused;})):0,scroll:old?old.scroll:0,homeFocus:old?old.homeFocus:undefined});my=sequence;shown=true;if(partial)$('hint').textContent='Updating titles… · Arrows to browse';else if(data.stale)$('hint').textContent=staleHint;if(old&&nav)focus(selectedMenu());else if(old&&focused){var match=Array.prototype.find.call($('view').querySelectorAll('.tile'),function(b){return b._post.url===focused;});if(match)focus(match);}}
    if(cached){if(!resuming)display(cached,true);$('hint').textContent='Updating titles… · Arrows to browse';}else{var skeleton=el('div','loading-grid');for(var i=0;i<12;i++)skeleton.appendChild(el('div','loading-card'));$('view').appendChild(skeleton);loading('Loading titles…');focus(selectedMenu());}
    FP.catalogue(path,function(message){if(my===sequence&&!shown)$('app-loading-text').textContent=message;},function(data){if(my===sequence&&!shown&&data.posts.length)display(data,true);}).then(function(data){if(my!==sequence)return;if(data.offline&&cached)data=cached;TVExperience.cache(path,data);display(data);}).catch(function failure(e){if(my!==sequence)return;
      if(!$('modal').classList.contains('hidden')){
        deferredList=function(){failure(e);};
        return;
      }
      if(shown){loaded();if(screen)screen.refreshing=false;$('hint').textContent='Offline or source unavailable · Showing saved titles · Refresh to retry';note('Could not refresh. Showing saved titles.');}else error(e.message,function(){loadList(path,title,false);});});
  }
  function bindPaging(scroll,s){scroll.onscroll=function(){if(screen!==s||!s.next||s._moreFailed)return;if(scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<360)more(s);};}
  function nearEnd(e){if(!screen||screen.kind!=='list'||!screen.next||screen._moreFailed||!e||!e._post||e.dataset.grid!=='catalogue')return;var cards=Array.prototype.slice.call(e.parentElement.querySelectorAll('.tile')),i=cards.indexOf(e),cols=screen.home?3:e.parentElement.classList.contains('episode-grid')?4:7;if(i>=cards.length-cols)more(screen);}
  function more(s,advance) {
    if(!s||screen!==s||!s.next||TVPlayer.open||document.hidden)return;
    // A prefetch can already be running when the viewer reaches the edge.
    if(s._morePending){
      if(advance){s._morePending.origin=cur;s._morePending.step=advance;}
      return;
    }
    var my=sequence,path=s.next,scroll=$('view').querySelector('.grid-scroll');
    var pending=s._morePending={origin:cur,step:advance||0};
    s._moreFailed=false;
    var placeholder=el('div','pagination-loading');
    placeholder.setAttribute('role','status');placeholder.setAttribute('aria-label','Loading titles');
    for(var n=0;n<6;n++)placeholder.appendChild(el('div','loading-card'));
    scroll.appendChild(placeholder);scroll.setAttribute('aria-busy','true');
    function finish(){
      s._morePending=false;
      placeholder.remove();scroll.setAttribute('aria-busy','false');
    }
    FP.catalogue(path).then(function(r){
      if(my!==sequence||screen!==s)return;
      var seen={},index=s.posts.length;
      s.posts.forEach(function(p){seen[p.url]=true;});
      r.posts.forEach(function(p){if(!seen[p.url]){s.posts.push(p);seen[p.url]=true;}});
      s.dateCheckStart=index;s.next=r.next===path?null:r.next;
      finish();
      if(!patchList(s,{posts:s.posts,next:s.next,sortLabel:s.sortLabel},false))drawList(s);
      if(pending.step&&cur===pending.origin){
        var nextIndex=Math.min(cur._index+pending.step,s.posts.length-1);
        var target=s.home?cur.nextElementSibling:$('view').querySelector('[data-grid="catalogue"][data-index="'+nextIndex+'"]');
        if(target)focus(target);
      }
    }).catch(function(e){
      if(my!==sequence||screen!==s)return;
      finish();s._moreFailed=true;
      note(e.message+(s.home?' · Press Right at the end to retry.':' · Press Down at the end to retry.'));
    });
  }
  function savedRecords(){
    var a;
    try{a=window.FPStore?FPStore.read('farsiplex.saved',[]):JSON.parse(localStorage.getItem('farsiplex.saved')||'[]');}
    catch(_){return [];}
    var seen=Object.create(null);
    return Array.isArray(a)?a.filter(function(p){
      if(!p||typeof p.title!=='string'||typeof p.url!=='string'||!/^https?:\/\/(?:farsiplex|farsiland)\.com\//.test(p.url))return false;
      var key=FP.permalinkKey(p.url);
      if(seen[key])return false;
      seen[key]=true;return true;
    }):[];
  }
  function savedItems(){
    // Episode availability is temporary. Never write a filtered display list
    // back to storage or let catalogue hydration mutate the stored records.
    return savedRecords().map(function(p){return Object.assign({},p);}).filter(function(p){
      return !FP.hasEpisodes||FP.hasEpisodes(p);
    });
  }
  function savedIndex(records,p){
    var key=FP.permalinkKey(p.url);
    return records.findIndex(function(x){return FP.permalinkKey(x.url)===key;});
  }
  function save(p,b){
    var a=savedRecords(),i=savedIndex(a,p);
    if(i>=0)a.splice(i,1);else a.unshift({url:p.url,title:p.title,image:p.image,sub:p.meta||''});
    try{
      localStorage.setItem('farsiplex.saved',JSON.stringify(a.slice(0,100)));
      b.textContent=i>=0?'♡ Save':'♥ Saved';
    }catch(_){note('Could not save this title.');}
  }
  function saved(){drawList({kind:'list',title:'Saved titles',saved:true,path:null,next:null,index:0});}
  function continueWatching(){drawList({kind:'list',title:'Continue watching',resume:true,posts:WatchHistory.continueList(),path:null,next:null,index:0});}
  function renderDetail(s) {
    resetView(pageTitle(s.post)); screen=s;document.body.classList.add('detail-screen');backdrop(s.post,true); var p=s.post,d=el('div',s.post.episodes.length?'details series-details':'details'),top=el('div','detail-top'),im=image(p,'detail-poster');top.appendChild(im);var copy=el('div','detail-copy');copy.appendChild(el('h3','',p.title));copy.appendChild(el('div','detail-meta',p.meta));copy.appendChild(el('div','plot',p.plot||'No description available.'));var actions=el('div','actions');
    TVExperience.updateFollow(p);var progress=WatchHistory.get(p.url);if(p.watch){actions.appendChild(button(progress?'▶ Resume '+WatchHistory.time(progress.position):'▶ Watch',function(){chooseSources(p,progress?progress.position:0);},'action'));if(progress)actions.appendChild(button('Start over',function(){chooseSources(p,0);},'action secondary'));}else if(p.episodes.length){var start=seriesStart(p);if(start.episode)actions.appendChild(button(start.progress?'▶ Resume '+start.episode.title:'▶ Play '+start.episode.title,function(){openEpisode(start.episode);},'action primary-play'));}
    if(p.episodes.length){actions.appendChild(button('Episode options',function(){var start=seriesStart(p);if(start.episode)openEpisode(start.episode,{forceChoice:true});},'action secondary'));var follow=button(TVExperience.isFollowing(p)?'✓ Following':'+ Follow series',function(){if(TVExperience.toggleFollow(p)){TVExperience.updateFollow(p);follow.textContent=TVExperience.isFollowing(p)?'✓ Following':'+ Follow series';}},'action secondary');actions.appendChild(follow);}var has=savedIndex(savedRecords(),p)>=0,saveB=button(has?'♥ Saved':'♡ Save',function(){save(p,saveB);},'action secondary');actions.appendChild(saveB);if(window.TitleProviders)actions.appendChild(button('Source: '+TitleProviders.label(p),function(){providerModal(p,function(selected){renderDetail({kind:'detail',post:selected});});},'action secondary'));if(p.watch)actions.appendChild(button('Choose quality',function(){chooseSources(p,progress?progress.position:0,true);},'action secondary'));copy.appendChild(actions);if(p.cast&&p.cast.length)copy.appendChild(el('div','cast-line','Cast: '+p.cast.map(function(c){return c.name;}).join(' · ')));top.appendChild(copy);d.appendChild(top);
    if(p.episodes.length){d.appendChild(el('h3','episode-heading','Episodes'));d.appendChild(seasonTabs(p.episodes,s.season||0,function(n){s.season=n;s.buttonIndex=0;renderDetail(s);focus($('view').querySelector('[data-season="'+n+'"]'));}));var eps=el('div','episodes');p.episodes.filter(function(ep){return !s.season||TVUI.season(ep)===s.season;}).forEach(function(ep,i){var b=episodeCard(ep,i,function(card){focus(card);detail(ep,true,true);});eps.appendChild(b);});d.appendChild(eps);}
    if(p.seasons.length){d.appendChild(el('h3','episode-heading','Seasons'));p.seasons.forEach(function(season){d.appendChild(button(season.title,function(){var my=sequence;var token=loading('Loading episodes…');FP.season(season.id).then(function(posts){if(my!==sequence)return;push();drawList({kind:'list',title:season.title,posts:posts,next:null,index:0});}).catch(function(e){if(my!==sequence)return;loaded(token);note(e.message);});},'action secondary'));});}
    if(progress)actions.appendChild(button('Remove progress',function(){WatchHistory.remove(p.url);renderDetail(s);},'action secondary'));
    if(!p.watch&&!p.episodes.length&&!p.seasons.length)d.appendChild(el('p','plot','The website has not listed a playable source or episodes for this title.'));
    var related=p.related&&p.related.length?p.related:recentCatalogue.filter(function(item){return kind(item)===kind(p)&&FP.permalinkKey(item.url)!==FP.permalinkKey(p.url);}).slice(0,8);if(related.length){d.appendChild(el('h3','episode-heading',p.related&&p.related.length?'Related titles':'More to explore'));var relatedRow=el('div','related-row'),relatedTrack=el('div','scroll-track');relatedRow.appendChild(relatedTrack);related.forEach(function(item,i){var card=tile(item,i);card.dataset.grid='related';relatedTrack.appendChild(card);});d.appendChild(relatedRow);}
    $('view').appendChild(d);d.scrollTop=s.scroll||0;focus(d.querySelectorAll('button')[s.buttonIndex||0]||d.querySelector('button'));
  }
  function detail(post,add,autoWatch) { if(window.FPWork)FPWork.urgent(post); if(kind(post)==='Episode'){openEpisode(post);return;}if(add)push();var my=resetView(pageTitle(post));screen={kind:'loading',post:post,title:post.title};loading('Loading details…');FP.detail(post).then(function(p){if(my===sequence){renderDetail({kind:'detail',post:p});if(autoWatch&&p.watch){var progress=WatchHistory.get(p.url);chooseSources(p,progress?progress.position:0);}else if(autoWatch&&p.episodes.length){var start=seriesStart(p);if(start.episode)openEpisode(start.episode);}}}).catch(function(e){if(my===sequence)error(e.message,function(){detail(post,false,autoWatch);});}); }
  function modal(title,message,choices,onClose,cancelLabel) {
    cancelNext();
    loaded();
    modalMemory=cur;
    var dialog=$('modal');
    dialog.innerHTML='';
    dialog.classList.remove('hidden');
    var quality=title==='Choose video quality';
    var exit=title==='Close FarsiPlex?';
    var box=el('div','modal-box'+(quality?' quality-modal':'')+(exit?' exit-confirm':''));
    box.setAttribute('role','dialog');
    box.setAttribute('aria-modal','true');
    box.setAttribute('aria-labelledby','dialog-title');
    if(quality)box.appendChild(el('div','quality-eyebrow','Picture quality'));
    var heading=el('h3','',title);
    heading.id='dialog-title';
    box.appendChild(heading);
    if(message)box.appendChild(el('p','',message));
    var actions=exit?el('div','modal-actions'):box;
    var cancel=button(cancelLabel||'Cancel',function(){closeModal();},'choice secondary modal-cancel');
    if(exit)actions.appendChild(cancel);
    choices.forEach(function(c){
      var b=button(c.label,c.fn,'choice');
      if(title==='Choose source')b.setAttribute('aria-label',c.label);
      if(c.current)b.dataset.currentProvider='true';
      if(quality&&c.quality)TVUI.qualityContent(b,{label:c.label,sub:c.sub});
      else if(c.sub)b.appendChild(el('small','',c.sub));
      actions.appendChild(b);
    });
    if(exit)box.appendChild(actions);
    else box.appendChild(cancel);
    dialog.appendChild(box);
    modalBack=onClose||null;
    focus(box.querySelector('button'));
  }
  function closeModal(silent) { if(window.TVGlass)TVGlass.exit($('modal'),false);providerRequest++;loaded();cancelNext(); $('modal').classList.add('hidden');$('modal').innerHTML='';var fn=modalBack;modalBack=null;if(modalMemory&&document.body.contains(modalMemory))focus(modalMemory);modalMemory=null;if(fn&&silent!==true)fn();
    var display=deferredList;
    if(display&&$('modal').classList.contains('hidden')){deferredList=null;display();}
  }
  function providerModal(p,select,cancel){var my=sequence,pending=false,request;modal('Choose source',p.title,['FarsiPlex','Farsiland'].map(function(label){return{label:label,current:TitleProviders.label(p)===label,sub:TitleProviders.label(p)===label?'Current source':(kind(p)==='Episode'?'Find this episode on ':'Find this title on ')+label,fn:function(){if(pending)return;pending=true;$('dialog-title').textContent='Checking '+label+'…';var status=$('modal').querySelector('p');if(status)status.textContent='Checking '+label+'…';if(window.FPDiagnostics)FPDiagnostics('provider-check',{provider:label});loading('Checking '+label+'…');TitleProviders.select(p,label).then(function(target){if(request!==providerRequest||my!==sequence)return;loaded();closeModal(true);select(target);},function(e){if(request!==providerRequest||my!==sequence)return;loaded();pending=false;var status=$('modal').querySelector('p');var missing=/verified/.test(e.message);
        $('dialog-title').textContent=missing?'No match on '+label:'Could not check '+label;
        if(status)status.textContent=missing?p.title+' · No verified '+(kind(p)==='Episode'?'episode':'title')+' found. Choose '+TitleProviders.label(p)+' or Back.':e.message;
        var current=$('modal').querySelector('[data-current-provider]');
        if(missing&&current)focus(current);
        if(window.FPDiagnostics)FPDiagnostics('provider-failed',{provider:label,status:e.status||0,reason:/verified/.test(e.message)?'no-match':/reach/.test(e.message)?'network':'other'});});}};}),cancel||null,'Back');request=++providerRequest;}
  function resolvePlayable(sources,source,valid){var ordered=[source].concat(sources.filter(function(s){return s!==source&&s.label===source.label;}),sources.filter(function(s){return s.label!==source.label;})),i=0;
    function next(){if(!valid())return Promise.reject(new Error('Playback cancelled.'));var src=ordered[i++];return FP.resolve(src.url).then(function(urls){if(!urls||!urls.length)throw new Error('No video source returned.');return{urls:urls,source:src};}).catch(function(e){if(i<ordered.length&&valid())return next();throw e;});}return next();
  }
  function chooseSources(p,resumeAt,forceChoice,providerChosen) {
    if(pendingPlayback||TVPlayer.open)return;
    if(window.TitleProviders&&!providerChosen){
      providerModal(p,function(selected){
        var progress=WatchHistory.get(selected.url);
        if(selected.url!==p.url)renderDetail({kind:'detail',post:selected});
        chooseSources(selected,selected.url===p.url?resumeAt:progress?progress.position:0,forceChoice,true);
      });
      return;
    }
    var my=sequence,request=pendingPlayback={};
    function valid(){return pendingPlayback===request&&my===sequence&&!TVPlayer.open;}
    function cancel(){if(valid()){pendingPlayback=null;loaded();}}
    function fail(title,e){if(valid()){cancel();modal(title,e.message,[],null,'Back');}}
    loading('Finding video qualities…');
    FP.sources(p.watch).then(function(sources){
      if(!valid())return;
      if(!sources.length)throw new Error('No video qualities are available for this title.');
      function play(src){
        if(!valid()||request.opening)return;
        request.opening=true;
        var memory=modalMemory;
        closeModal(true);loading('Opening video…');
        resolvePlayable(sources,src,valid).then(function(result){
          if(!valid())return;
          src=result.source;
          cancel();
          TVPlayer.start(p.title,result.urls,function(result){
            $('notice').classList.remove('show');
            if(screen&&screen.kind==='detail'&&screen.post.url===p.url){remember();renderDetail(screen);}
            else if(memory&&document.body.contains(memory))focus(memory);
            if(result&&result.completed)offerNext(p,result.quality||src);
          },{post:p,resume:resumeAt||0,onEpisode:openEpisode,
            onNext:function(ep,quality){openEpisode(ep,{autoplay:true,preferred:quality||src});},
            qualitySources:sources,quality:src,resolveQuality:function(source){return FP.resolve(source.url);}});
        }).catch(function(e){fail('Could not open video',e);});
      }
      var preferred=!forceChoice&&TVExperience.pick(sources);
      if(preferred)play(preferred);
      else modal('Choose video quality',p.title,sources.map(function(src){
        return {label:src.label,sub:src.server,quality:src,fn:function(){play(src);}};
      }),cancel);
    }).catch(function(e){fail('Video unavailable',e);});
  }
  // Episodes are a playback dialog over the originating list, never a detail screen.
  function restoreEpisode(flow){if(sequence!==flow.id)return;episodeFlow=null;var origin=flow.origin;if(origin&&origin.kind==='list')restoreList(origin);else if(origin&&origin.kind==='detail')renderDetail(origin);else if(origin&&origin.kind==='search')search();else loadList('/explore/','Discover',false);}
  function openEpisode(post,playbackOptions){if(window.FPWork)FPWork.urgent(post);cancelNext();playbackOptions=playbackOptions||{};remember();var flow={origin:screen,id:++sequence,post:null,autoplay:!!playbackOptions.autoplay};episodeFlow=flow;loading('Finding episode video…');
    function valid(){return episodeFlow===flow&&sequence===flow.id;}
    function failed(message){if(!valid())return;if(window.FPDiagnostics)FPDiagnostics('episode-failed',{stage:/format/.test(message)?'format':/source/.test(message)?'sources':/reach/.test(message)?'network':'other'});modal('Video unavailable',message,window.TitleProviders?[{label:'Choose source',fn:function(){closeModal(true);providerModal(flow.post||post,function(selected){restoreEpisode(flow);openEpisode(selected,{providerChosen:true});},function(){restoreEpisode(flow);});}}]:[],function(){restoreEpisode(flow);},'Back to list');}
    FP.detail(post).then(function(p){if(!valid())return;flow.post=Object.assign({},post,p);if(window.TitleProviders&&!playbackOptions.autoplay&&!playbackOptions.providerChosen)return new Promise(function(resolve){providerModal(flow.post,resolve,function(){restoreEpisode(flow);});});return flow.post;}).then(function(p){if(!valid()||!p)return;flow.post=p;if(!p.watch)throw new Error('The website has not listed a playable source for this episode.');return FP.sources(p.watch);}).then(function(sources){if(!valid()||!sources)return;var p=flow.post,progress=WatchHistory.get(p.url),resumeAt=progress?progress.position:0;
      function playSource(src){if(!valid())return;closeModal(true);loading('Opening video…');resolvePlayable(sources,src,valid).then(function(result){if(!valid())return;src=result.source;var urls=result.urls;loaded();TVPlayer.start(p.title,urls,function(result){if(!valid())return;restoreEpisode(flow);if(result&&result.completed)offerNext(p,result.quality||src);},{post:p,resume:resumeAt,onEpisode:openEpisode,onNext:function(ep,quality){openEpisode(ep,{autoplay:true,preferred:quality||src});},qualitySources:sources,quality:src,resolveQuality:function(source){return FP.resolve(source.url);}});}).catch(function(e){failed(e.message);});}
      if(!sources.length)throw new Error('No video qualities are available for this episode.');
      function choices(){if(!valid())return;var options=sources.map(function(src){return{label:src.label,sub:(resumeAt?'Resume '+WatchHistory.time(resumeAt)+' · ':'')+(src.server||''),quality:src,fn:function(){playSource(src);}};});
        if(progress&&resumeAt)options.push({label:'Start over',sub:'Choose a quality to play from the beginning',fn:function(){resumeAt=0;choices();}});
        options.push({label:WatchHistory.isWatched(p.url)?'Mark unwatched':'Mark watched',fn:function(){if(WatchHistory.markWatched(p,!WatchHistory.isWatched(p.url))){progress=WatchHistory.get(p.url);resumeAt=progress?progress.position:0;choices();}else note('Could not save the watched marker.');}});
        options.push({label:savedIndex(savedRecords(),p)>=0?'Remove from Saved':'Save episode',fn:function(){save(p,{textContent:''});choices();}});
        if(progress)options.push({label:'Remove progress',fn:function(){WatchHistory.remove(p.url);progress=null;resumeAt=0;choices();}});
        $('notice').classList.remove('show');modal('Choose video quality',p.title,options,function(){restoreEpisode(flow);},'Back to list');
      }
      var preferred=TVExperience.pick(sources,playbackOptions.preferred);if(!playbackOptions.forceChoice&&(playbackOptions.autoplay||preferred))playSource(preferred||sources[0]);else choices();
    }).catch(function(e){failed(e.message);});
  }
  function search() {
    resetView('Search');
    screen={kind:'search',title:'Search',lastKey:0};
    var persian=keyboardLang==='fa';
    var panel=el('div','search-panel'),box=el('div','search-box'),display=el('input');
    var kb=el('div','keyboard'),actions=el('div','keyboard-actions');
    var rows=persian
      ? ['اآبپتثجچحخدذر','زژسشصضطظعغفقک','گلمنوهیئؤءأإۀ','۰۱۲۳۴۵۶۷۸۹-،\u200c']
      : ['abcdefghijklm','nopqrstuvwxyz',"0123456789-.'"];
    display.placeholder=persian?'جستجوی فیلم و سریال':'Search movies and series';
    display.value=searchText;
    display.setAttribute('aria-label','Search');
    display.setAttribute('dir','auto');
    display.setAttribute('enterkeyhint','search');
    display.onfocus=function(){if(cur!==display)focus(display);};
    display.oninput=function(){searchText=display.value;};
    display.onkeydown=function(e){
      if(e.isComposing){e.stopPropagation();return;}
      // Samsung IME Done and Cancel can arrive instead of Enter and Back.
      if(e.keyCode===13||e.keyCode===65376||e.keyCode===65385){
        e.preventDefault();e.stopPropagation();
        if(e.keyCode===65385)focus(kb.querySelector('[data-index="'+screen.lastKey+'"]'));
        else {searchText=display.value;runSearch();}
      }
    };
    box.appendChild(display);panel.appendChild(box);
    function edit(value){searchText=value;display.value=value;}
    var index=0;
    rows.forEach(function(chars){
      var row=el('div','keyboard-row');
      chars.split('').forEach(function(c){
        var half=c==='\u200c';
        var b=button(half?'نیم‌فاصله':c,function(){edit(searchText+c);},half?'key joiner':'key');
        b.dataset.grid='keyboard';b.dataset.index=index++;
        row.appendChild(b);
      });
      kb.appendChild(row);
    });
    function action(id,label,fn){
      var b=button(label,fn,'key wide');
      b.dataset.searchAction=id;
      actions.appendChild(b);
    }
    action('language',persian?'English':'فارسی',function(){keyboardLang=persian?'en':'fa';search();});
    action('clear','Clear',function(){edit('');});
    action('delete','⌫ Delete',function(){edit(Array.from(searchText).slice(0,-1).join(''));});
    action('space','Space',function(){edit(searchText+' ');});
    action('submit','Search',runSearch);
    kb.appendChild(actions);panel.appendChild(kb);$('view').appendChild(panel);
    $('hint').textContent='Down to Search · OK to select · Back to return';
    focus(kb.querySelector('.key'));
  }
  function moveSearch(dir){
    var kb=$('view').querySelector('.keyboard'),row=cur.parentElement;
    var submit=kb.querySelector('[data-search-action="submit"]');
    function last(){return kb.querySelector('[data-index="'+screen.lastKey+'"]');}
    if(cur.tagName==='INPUT'){
      if(dir==='down')focus(last());
      return;
    }
    var action=!!cur.dataset.searchAction;
    if(!action)screen.lastKey=Number(cur.dataset.index);
    if(dir==='left'||dir==='right'){
      var adjacent=dir==='left'?cur.previousElementSibling:cur.nextElementSibling;
      if(adjacent)focus(adjacent);
      else if(dir==='left')focus(selectedMenu());
      else if(!action)focus(submit);
      return;
    }
    if(action){
      if(dir==='up')focus(last());
      return;
    }
    var other=dir==='up'?row.previousElementSibling:row.nextElementSibling;
    if(!other){focus($('view').querySelector('.search-box input'));return;}
    if(other.classList.contains('keyboard-actions')){focus(submit);return;}
    var column=Array.prototype.indexOf.call(row.children,cur);
    focus(other.children[Math.min(column,other.children.length-1)]);
  }
  function runSearch(){
    var q=searchText.trim();
    if(!FPSearch.normalize(q)){note('Enter a title to search.');return;}
    push();loadList('/?s='+encodeURIComponent(q),'Search: '+q,false);
  }
  function back(){if(TVPlayer.open){TVPlayer.key(10009);return;}if(!$('modal').classList.contains('hidden')){closeModal();return;}if(pendingPlayback){pendingPlayback=null;loaded();return;}if(episodeFlow){var flow=episodeFlow;restoreEpisode(flow);return;}if(stack.length){var s=stack.pop();if(s.kind==='list')restoreList(s);else if(s.kind==='detail')renderDetail(s);else if(s.kind==='search')search();else loadList(s.path||'/explore/',s.title||'Discover',false);return;}modal('Close FarsiPlex?','You can reopen it from Apps.',[{label:'Close app',fn:function(){try{tizen.application.getCurrentApplication().exit();}catch(_){closeModal();}}}]);}
  function move(dir){var all=candidates();if(!cur||all.indexOf(cur)<0){focus(all[0]);return;}if($('modal').classList.contains('hidden')&&cur.parentElement===$('nav')){var i=Array.prototype.indexOf.call($('nav').children,cur);if(dir==='up'||dir==='down')focus($('nav').children[Math.max(0,Math.min(menus.length-1,i+(dir==='down'?1:-1)))]);else if(dir==='right')focus($('view').querySelector('.tile,.episode,.key,button')||$('tools').querySelector('button'));return;}
    if(screen&&screen.kind==='search'&&cur.closest('.search-panel')){moveSearch(dir);return;}
    var strip=cur.closest('.home-row,.related-row');if(strip){var rowCards=Array.prototype.slice.call(strip.querySelectorAll('button')),at=rowCards.indexOf(cur);if(dir==='left'||dir==='right'){var next=at+(dir==='right'?1:-1);if(next<0)focus(selectedMenu());else if(next<rowCards.length){focus(rowCards[next]);nearEnd(cur);}else if(dir==='right'&&cur.dataset.grid==='catalogue')more(screen,1);return;}if(strip.classList.contains('home-row')){var sections=Array.prototype.slice.call(document.querySelectorAll('.home-section')),section=strip.closest('.home-section'),rowIndex=sections.indexOf(section)+(dir==='down'?1:-1),other=sections[rowIndex];focus(other?other.querySelectorAll('button')[Math.min(typeof other._focusIndex==='number'?other._focusIndex:at,other.querySelectorAll('button').length-1)]:dir==='up'?$('tools').querySelector('button'):null);return;}if(dir==='up'){focus($('view').querySelector('.episode')||$('view').querySelector('.actions button'));return;}}
    if(cur.closest('.home-hero')){var actions=Array.prototype.slice.call(cur.closest('.home-hero').querySelectorAll('button')),at=actions.indexOf(cur);if(dir==='down')focus(document.querySelector('.home-row button'));else if(dir==='left')focus(at>0?actions[at-1]:selectedMenu());else if(dir==='right')focus(actions[Math.min(actions.length-1,at+1)]);else if(dir==='up')focus($('tools').querySelector('button'));return;}
    if(cur.dataset.grid){var group=cur.dataset.grid,items=Array.prototype.slice.call(document.querySelectorAll('[data-grid="'+group+'"]')),i=items.indexOf(cur),cols=group==='continue'?4:group==='catalogue'?(cur.parentElement.classList.contains('episode-grid')||cur.parentElement.classList.contains('resume-grid')?4:7):group==='episodes'?3:13,n=i,step=dir==='right'?1:-1;if(dir==='left'||dir==='right'){if(step<0&&i%cols===0){focus(selectedMenu());return;}if(step>0&&(i%cols===cols-1||i===items.length-1))return;n+=step;}else if(dir==='down'){if(group==='continue'){focus(document.querySelector('.grid:not(.episode-grid) [data-grid="catalogue"][data-index="'+Math.min(i,screen.posts.length-1)+'"]'));return;}if(Math.floor(i/cols)===Math.floor((items.length-1)/cols)){if(group==='catalogue')more(screen,cols);else if(group==='episodes')focus(document.querySelector('.related-row button'));return;}n=Math.min(i+cols,items.length-1);}else{if(i<cols){if(group==='catalogue'&&document.querySelector('[data-grid="continue"]')){var resumeCards=document.querySelectorAll('[data-grid="continue"]');focus(resumeCards[Math.min(i,resumeCards.length-1)]);return;}focus($('tools').querySelector('button')||$('view').querySelector('.season-tab.selected')||$('view').querySelector('.actions button')||selectedMenu());return;}n-=cols;}focus(items[n]);nearEnd(cur);return;}
    var r=cur.getBoundingClientRect(),cx=(r.left+r.right)/2,cy=(r.top+r.bottom)/2,best=null,score=1e9;all.forEach(function(e){if(e===cur)return;var t=e.getBoundingClientRect(),x=(t.left+t.right)/2,y=(t.top+t.bottom)/2,dx=x-cx,dy=y-cy;if(dir==='left'&&dx>=-2||dir==='right'&&dx<=2||dir==='up'&&dy>=-2||dir==='down'&&dy<=2)return;var s=(dir==='left'||dir==='right')?Math.abs(dx)+Math.abs(dy)*4:Math.abs(dy)+Math.abs(dx)*2;if(s<score){score=s;best=e;}});if(best)focus(best);
  }
  menus.forEach(function(m,i){var b=button('',function(){menuIndex=i;stack=[];Array.prototype.forEach.call($('nav').children,function(x,j){x.classList.toggle('cur',j===i);});if(m[2]==='search')search();else if(m[2]==='saved')saved();else if(m[2]==='continue')continueWatching();else loadList(m[2],m[0],false);});var symbol=el('span','symbol'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d',['M3 10 12 3l9 7v10H6V10m3 10v-7h6v7','M4 4h16v16H4zM4 9h16M9 4v5m6-5v5','M3 5h18v13H3zM8 21h8m-4-3v3','M12 3a9 9 0 1 1-9 9 9 9 0 0 1 9-9m0 4v5l4 2','M21 21l-6-6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0','M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8'][i]);svg.appendChild(path);symbol.appendChild(svg);b.appendChild(symbol);b.appendChild(el('span','',m[0]));b.classList.toggle('cur',i===0);$('nav').appendChild(b);});
  document.addEventListener('keydown',function(e){if(window.FPGlassRail){FPGlassRail.key(e);if(e._fpRailHandled)return;}var k=e.keyCode;if(k===413&&nextTimer!==null&&!TVPlayer.open){e.preventDefault();closeModal();return;}if(TVPlayer.key(k)){e.preventDefault();return;}if(k===10009||k===27||(k===8&&document.activeElement.tagName!=='INPUT')){e.preventDefault();back();return;}if(document.activeElement.tagName==='INPUT'&&(k===37||k===39||k===8))return;if(k>=37&&k<=40){e.preventDefault();move({37:'left',38:'up',39:'right',40:'down'}[k]);}else if(k===13){e.preventDefault();if((pendingPlayback||episodeFlow)&&$('modal').classList.contains('hidden'))return;if(cur&&document.body.contains(cur))cur.click();}else if(k===9)e.preventDefault();});
  document.addEventListener('click',function(e){var b=e.target.closest('button,input');if(b&&b.offsetWidth&&!TVPlayer.open&&($('modal').classList.contains('hidden')||$('modal').contains(b)))focus(b);});
  document.addEventListener('visibilitychange',function(){if(document.hidden){if(nextTimer!==null)closeModal();else cancelNext();if(episodeFlow&&episodeFlow.autoplay&&!TVPlayer.open){var flow=episodeFlow;closeModal(true);restoreEpisode(flow);}}});
  try{['MediaPlayPause','MediaPlay','MediaPause','MediaStop','MediaFastForward','MediaRewind'].forEach(function(k){try{tizen.tvinputdevice.registerKey(k);}catch(_){}});}catch(_){}
  function clock(){if(document.hidden||TVPlayer.open)return;var d=new Date();$('clock').textContent=('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}clock();setInterval(clock,30000);
  function fit(){var s=Math.min(innerWidth/1920,innerHeight/1080,1);document.documentElement.style.transform=s<.99?'scale('+s+')':'';document.documentElement.style.transformOrigin='0 0';}fit();window.addEventListener('resize',fit);
  window.FPTV={seasonTabs:seasonTabs,episodeCard:episodeCard,postImage:image,get focused(){return cur;},get screen(){return screen;},focus:focus,back:back,search:search,loadList:loadList,detail:detail,continueWatching:continueWatching};
  loadList('/explore/','Discover',false);
  setTimeout(function(){var original=screen;TVExperience.hydrateHistory().then(function(changed){if(changed&&screen===original&&screen.kind==='list'&&(screen.home||screen.resume)&&!TVPlayer.open&&$('modal').classList.contains('hidden')){remember();if(!patchList(original,{posts:original.posts,next:original.next,sortLabel:original.sortLabel},false))drawList(screen);}});},3000);
})();
