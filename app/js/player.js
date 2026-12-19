/* Samsung AVPlay first; HTML video fallback for desktop preview. */
(function () {
  'use strict';
  var P = window.TVPlayer = { open:false, paused:false }, av=null, list=[], server=0, ticker=null, hideTimer=null, position=0, duration=0, failed=false, ready=false, generation=0;
  var seekTimer=null, seekWatch=null, seeking=false, target=null, actual=0, seekSerial=0, settleUntil=0, closeRequested=false, seekErrorPending=false;
  var episodeRows=[],episodeIndex=0,episodeRequest=0,selectEpisode=null,pendingEpisode=null;
  var episodeAll=[],pickerSeries=null,pickerSeason=0,seasonFocus=-1,controlsFocus=false,controlIndex=0,qualitySources=[],currentQuality=null,qualityResolver=null,qualityRequest=0,switchingQuality=false,nextAction=null,pendingAction=null,optionRows=[],optionIndex=0,subtitleEnabled=false,subtitleTimer=null,previews=[],previewRequest=0,previewCue=null,previewFailed={};
  var media=null,resumeAt=0,progressReady=false,lastSaved=0,completed=false,backendStarted=false,recoveryTried=[],recovering=false,recoveryToken=0,stallTimer=null;
  function pickerOpen(){return !$('episode-picker').classList.contains('hidden');}
  function closePicker(){if(window.TVGlass)TVGlass.exit($('episode-picker'),true);episodeRequest++;$('episode-picker').classList.add('hidden');episodeRows=[];episodeAll=[];seasonFocus=-1;}
  function pickerFocus(index){episodeIndex=Math.max(0,Math.min(episodeRows.length-1,index));var nodes=$('episode-picker-list').querySelectorAll('button');Array.prototype.forEach.call(nodes,function(b,i){b.classList.toggle('focus',i===episodeIndex);});var b=nodes[episodeIndex],box=$('episode-picker-list');if(b){if(window.FPImages)FPImages.focus(b);var left=Math.max(0,b.offsetLeft-(box.clientWidth-b.offsetWidth)/2);if(window.TVGlass)TVGlass.scroll(box,left);else box.scrollLeft=left;}}
  function chooseEpisode(index){var ep=episodeRows[index];if(!ep)return;var same=FP.permalinkKey(ep.url)===FP.permalinkKey(media.url);closePicker();if(same){show();return;}pendingEpisode=ep;P.close();}
  function pickerSeasonFocus(index){var tabs=$('episode-picker-seasons').querySelectorAll('button');if(!tabs.length)return;seasonFocus=Math.max(0,Math.min(tabs.length-1,index));Array.prototype.forEach.call(tabs,function(b,i){b.classList.toggle('focus',i===seasonFocus);});Array.prototype.forEach.call($('episode-picker-list').querySelectorAll('button'),function(b){b.classList.remove('focus');});}
  function drawPickerRows(season){pickerSeason=season;seasonFocus=-1;$('episode-picker-seasons').innerHTML='';$('episode-picker-seasons').appendChild(FPTV.seasonTabs(episodeAll,season,drawPickerRows));$('episode-picker-list').innerHTML='';episodeRows=episodeAll.filter(function(ep){return !season||TVUI.season(ep)===season;});var current=0;episodeRows.forEach(function(ep,i){var b=FPTV.episodeCard(ep,i,function(){chooseEpisode(i);}),same=FP.permalinkKey(ep.url)===FP.permalinkKey(media.url);if(same){current=i;b.classList.add('current');b.querySelector('.episode-play').textContent='Ⅱ';b.querySelector('.episode-meta').textContent='Playing · '+b.querySelector('.episode-meta').textContent;}$('episode-picker-list').appendChild(b);});pickerFocus(current);}
  function openPicker(){if(window.FPWork)FPWork.urgent(media);if(!media||!/\/episodes?\//.test(media.url)||!selectEpisode)return;controlsFocus=false;syncControls();var my=++episodeRequest;$('episode-picker').classList.remove('hidden');$('episode-picker-list').innerHTML='';$('episode-picker-seasons').innerHTML='';$('episode-picker-details').innerHTML='';$('episode-picker-status').textContent='Loading episodes…';$('osd').classList.add('off');$('player').classList.remove('controls-visible');clearTimeout(hideTimer);
    var parent=media.seriesUrl?Promise.resolve(media):FP.detail(media);
    parent.then(function(p){if(!p.seriesUrl)throw new Error('The website has not listed a series link for this episode.');if(window.FPWork)FPWork.urgent({url:p.seriesUrl});return FP.detail({url:p.seriesUrl,title:p.seriesTitle||'Series'});}).then(function(series){if(!P.open||my!==episodeRequest)return;pickerSeries=series;episodeAll=series.episodes||[];if(!episodeAll.length)throw new Error('No episodes are listed for this series.');var summary=$('episode-picker-details');summary.appendChild(FPTV.postImage(series,'detail-poster'));var copy=document.createElement('div');copy.className='detail-copy';var title=document.createElement('h3');title.textContent=series.title;title.setAttribute('dir','auto');copy.appendChild(title);var meta=document.createElement('div');meta.className='detail-meta';meta.textContent=series.meta||'';copy.appendChild(meta);var plot=document.createElement('div');plot.className='plot';plot.textContent=series.plot||'No description available.';plot.setAttribute('dir','auto');copy.appendChild(plot);summary.appendChild(copy);$('episode-picker-status').textContent='Episodes';var current=episodeAll.find(function(ep){return FP.permalinkKey(ep.url)===FP.permalinkKey(media.url);});drawPickerRows(TVUI.seasons(episodeAll).length>1&&current?TVUI.season(current):0);
    }).catch(function(e){if(P.open&&my===episodeRequest)$('episode-picker-status').textContent=e.message;});
  }
  function controlButtons(){return Array.prototype.filter.call($('player-controls').querySelectorAll('button'),function(b){return !b.classList.contains('hidden');});}
  function syncControls(){var buttons=controlButtons();controlIndex=Math.max(0,Math.min(buttons.length-1,controlIndex));buttons.forEach(function(b,i){b.classList.toggle('focus',controlsFocus&&i===controlIndex);});TVUI.controlLabel($('player-controls').querySelector('[data-action="play"]'),'play',P.paused?'Play':'Pause');
    var qualityButton=$('player-controls').querySelector('[data-action="quality"]');
    var value=qualityButton.querySelector('.control-value');
    if(!value){value=document.createElement('span');value.className='control-value';qualityButton.appendChild(value);}
    value.textContent=currentQuality?currentQuality.label:'';
    qualityButton.setAttribute('aria-label','Quality'+(currentQuality?' '+currentQuality.label:''));
  }
  function optionsOpen(){return !$('player-options').classList.contains('hidden');}
  function closeOptions(){qualityRequest++;switchingQuality=false;$('player-options').classList.remove('quality-panel','quality-busy');$('player-options').setAttribute('aria-busy','false');$('player-options-caption').classList.add('hidden');$('player-options-progress').classList.add('hidden');if(window.TVGlass)TVGlass.exit($('player-options'),false);$('player-options').classList.add('hidden');optionRows=[];}
  function optionFocus(i){optionIndex=Math.max(0,Math.min(optionRows.length-1,i));var buttons=$('player-options-list').querySelectorAll('button');Array.prototype.forEach.call(buttons,function(b,j){b.classList.toggle('focus',j===optionIndex);});var b=buttons[optionIndex];if(b)b.scrollIntoView({block:'nearest'});}
  function qualityMenu(){if((!ready&&!failed)||seeking||target!==null){status('Wait for playback to finish loading or seeking.');show();return;}closeOptions();controlsFocus=false;syncControls();optionRows=qualitySources.map(function(source){return{label:source.label+(source===currentQuality?' · Playing':'')+(source.server?' · '+source.server:''),fn:function(){switchQuality(source);}};});optionRows.push({label:'Back to video',fn:function(){closeOptions();show();}});$('player-options-title').textContent='Quality';$('player-options').classList.add('quality-panel');$('player-options-caption').classList.remove('hidden');$('player-options-list').innerHTML='';optionRows.forEach(function(row,i){var b=document.createElement('button');b.textContent=row.label;b.onclick=row.fn;if(i<qualitySources.length)TVUI.qualityContent(b,{label:qualitySources[i].label,sub:qualitySources[i].server||'Available',current:qualitySources[i]===currentQuality,accessibleLabel:row.label});else b.classList.add('quality-back');$('player-options-list').appendChild(b);});$('player-options').classList.remove('hidden');clearTimeout(hideTimer);optionFocus(Math.max(0,qualitySources.indexOf(currentQuality)));}
  function switchQuality(source){if(switchingQuality)return;if(source===currentQuality&&!failed){closeOptions();show();return;}var request=++qualityRequest,my=generation;switchingQuality=true;$('player-options').classList.add('quality-busy');$('player-options').setAttribute('aria-busy','true');$('player-options-progress').classList.remove('hidden');$('player-options-progress-text').textContent='Opening '+source.label+'…';$('player-options-title').textContent='Quality';Promise.resolve().then(function(){return qualityResolver(source);}).then(function(urls){if(!P.open||request!==qualityRequest||my!==generation)return;if(!urls||!urls.length)throw new Error('No video link was returned.');var paused=P.paused,at=playbackPoint();saveProgress(true);currentQuality=source;if(recoveryTried.indexOf(source)<0)recoveryTried.push(source);list=urls;server=0;resumeAt=at;closeOptions();loadPreviews(urls.previewTrack||(media&&media.previewTrack));load(paused);},function(){if(P.open&&request===qualityRequest&&my===generation){switchingQuality=false;$('player-options').classList.remove('quality-busy');$('player-options').setAttribute('aria-busy','false');$('player-options-progress').classList.add('hidden');$('player-options-title').textContent='Could not load quality · Choose again or Back';}}).catch(function(){if(P.open&&request===qualityRequest&&my===generation){switchingQuality=false;$('player-options').classList.remove('quality-busy');$('player-options').setAttribute('aria-busy','false');$('player-options-progress').classList.add('hidden');$('player-options-title').textContent='Could not load quality · Choose again or Back';}});}
  function tracks(){if(!ready||seeking||target!==null){status('Audio and subtitles are available once playback is ready.');return;}closeOptions();var rows=[];try{if(av&&av.getTotalTrackInfo){var infos=av.getTotalTrackInfo();infos.forEach(function(t){if(t.type!=='AUDIO'&&t.type!=='TEXT')return;var extra={};try{extra=typeof t.extra_info==='string'?JSON.parse(t.extra_info):t.extra_info||{};}catch(_){}var language=extra.language||extra.track_lang||'Track '+t.index;rows.push({label:(t.type==='AUDIO'?'Audio · ':'Subtitles · ')+language,fn:function(){try{av.setSelectTrack(t.type,t.index);if(t.type==='TEXT'){av.setSilentSubtitle(false);subtitleEnabled=true;}closeOptions();show();status((t.type==='AUDIO'?'Audio':'Subtitles')+' · '+language);}catch(_){status('This track could not be selected.');closeOptions();show();}}});});if(infos.some(function(t){return t.type==='TEXT';}))rows.unshift({label:'Subtitles off',fn:function(){try{av.setSilentSubtitle(true);subtitleEnabled=false;$('player-subtitle').textContent='';}catch(_){}closeOptions();show();}});}else if(!av){Array.prototype.forEach.call($('video').textTracks||[],function(t,i){rows.push({label:'Subtitles · '+(t.label||t.language||'Track '+(i+1)),fn:function(){Array.prototype.forEach.call($('video').textTracks,function(other){other.mode=other===t?'showing':'disabled';});closeOptions();show();}});});if(rows.length)rows.unshift({label:'Subtitles off',fn:function(){Array.prototype.forEach.call($('video').textTracks,function(t){t.mode='disabled';});closeOptions();show();}});}}catch(_){}if(!rows.length)rows.push({label:'No selectable tracks in this source · Back',fn:function(){closeOptions();show();}});optionRows=rows;$('player-options-title').textContent='Audio & subtitles';$('player-options-list').innerHTML='';rows.forEach(function(row){var b=document.createElement('button');b.textContent=row.label;b.onclick=row.fn;$('player-options-list').appendChild(b);});$('player-options').classList.remove('hidden');clearTimeout(hideTimer);optionFocus(0);}
  function controlAction(action){if(closeRequested)return;if(action==='play'){P.paused=!P.paused;if(!seeking)applyPause();if(P.paused)saveProgress(true);status(P.paused?'Paused':'Playing');syncControls();show();}else if(action==='episodes')openPicker();else if(action==='next'){var my=generation;if(window.FPWork)FPWork.urgent(media);status('Checking next episode…');FP.nextEpisode(media).then(function(next){if(!P.open||my!==generation)return;if(next){if(nextAction){var action=nextAction,quality=currentQuality;pendingAction=function(){action(next,quality);};}else pendingEpisode=next;P.close();}else{status('No next episode listed.');show();}},function(){if(P.open&&my===generation){status('Could not load the next episode.');show();}});}else if(action==='quality'&&qualityResolver)qualityMenu();else if(action==='tracks')tracks();}
  function loadPreviews(u){previews=[];previewFailed={};previewCue=null;var my=++previewRequest;if(!u)return;try{var link=new URL(u);if(!/^https?:$/.test(link.protocol))return;var x=new XMLHttpRequest();x.open('GET',link.href,true);x.timeout=5000;x.onload=function(){if(my===previewRequest&&x.status>=200&&x.status<300)previews=TVUI.parsePreviews(x.responseText,link.href);};x.onerror=x.ontimeout=function(){};x.send();}catch(_){} }
  function previewImage(){var image=$('seek-preview-art').querySelector('img');if(previewCue&&previewCue.crop&&image.naturalWidth){var c=previewCue.crop,scale=Math.min(320/c[2],180/c[3]);image.style.width=(image.naturalWidth*scale)+'px';image.style.height='auto';image.style.left=(-c[0]*scale)+'px';image.style.top=(-c[1]*scale)+'px';image.style.objectFit='fill';}else{image.style.width='320px';image.style.height='180px';image.style.left='0';image.style.top='0';image.style.objectFit='cover';}}
  function showPreview(){var time=target===null?position:target,cue=previews.find(function(c){return !previewFailed[c.image]&&c.start<=time&&time<c.end;}),src=cue?cue.image:media&&(media.image||media.detailImage);previewCue=cue||null;var image=$('seek-preview-art').querySelector('img');if(src){if(image.getAttribute('src')!==src)image.src=src;image.classList.remove('hidden');image.onload=previewImage;image.onerror=function(){if(previewCue){previewFailed[previewCue.image]=true;showPreview();}else{image.classList.add('hidden');$('seek-preview-label').textContent='Seek to '+fmt(target===null?position:target);}};previewImage();}else image.classList.add('hidden');$('seek-preview-label').textContent=(cue?'':src?'Artwork · ':'Seek to ')+fmt(time);$('seek-preview').classList.remove('hidden');}
  function saveProgress(force){if(!P.open||!media||!progressReady||completed||seeking||target!==null)return;if(force||Date.now()-lastSaved>=5000){if(WatchHistory.save(media,position,duration))lastSaved=Date.now();}}
  function ended(){if(!P.open||completed)return;completed=true;if(media)WatchHistory.complete(media);P.close();}
  function $(id){return document.getElementById(id);}
  function fmt(s){s=Math.max(0,Math.floor(s));return(s>=3600?Math.floor(s/3600)+':':'')+(s>=3600&&Math.floor(s/60)%60<10?'0':'')+Math.floor(s/60)%60+':'+('0'+s%60).slice(-2);}
  function show(){ $('player').classList.add('controls-visible');syncControls();$('osd').classList.remove('off');clearTimeout(hideTimer);if(!failed&&!seeking&&target===null&&!pickerOpen()&&!optionsOpen())hideTimer=setTimeout(function(){$('osd').classList.add('off');$('player').classList.remove('controls-visible');controlsFocus=false;syncControls();},6500); }
  function status(s){$('player-status').textContent=s;}
  function drawTime(){var displayed=target===null?position:target;var elapsed=$('player-time').querySelector('.elapsed');
    if(!elapsed){
      $('player-time').textContent='';
      elapsed=document.createElement('span');
      elapsed.className='elapsed';
      var remaining=document.createElement('span');
      remaining.className='remaining';
      $('player-time').appendChild(elapsed);
      $('player-time').appendChild(remaining);
    }
    elapsed.textContent=fmt(displayed);
    $('player-time').querySelector('.remaining').textContent='−'+fmt(Math.max(0,duration-displayed));
    $('player-time').setAttribute('aria-label',fmt(displayed)+' elapsed, '+fmt(Math.max(0,duration-displayed))+' remaining');
    $('progress-fill').style.width=(duration?Math.min(100,displayed/duration*100):0)+'%';}
  function tick(){if(!P.open)return;if(!av&&ready){actual=$('video').currentTime||0;duration=$('video').duration||0;if(target===null&&!seeking)position=actual;}if(!document.hidden&&(!$('osd').classList.contains('off')||seeking||target!==null)){drawTime();if(window.FPPerf)FPPerf.clockPaints++;}saveProgress(false);}
  function resetSeek(){$('seek-preview').classList.add('hidden');clearTimeout(seekTimer);clearTimeout(seekWatch);seekTimer=null;seekWatch=null;seeking=false;target=null;closeRequested=false;seekErrorPending=false;settleUntil=0;seekSerial++;}
  function playbackPoint(){
    // Only use the initial bookmark until playback has a confirmed playhead.
    return target!==null?target:(progressReady?position:resumeAt);
  }
  function error(){if(!P.open||recovering||failed)return;
    // A stream error is separate from AVPlay's seek completion callback.
    // Defer any native stop, close or reload until that callback arrives.
    if(av&&seeking){seekErrorPending=true;return;}
    if(closeRequested){resetSeek();P.close();return;}
    if(optionsOpen()||switchingQuality)closeOptions();
    saveProgress(true);var at=playbackPoint(),paused=P.paused;resetSeek();resumeAt=at;
    if(server+1<list.length){server++;load(paused);status('Trying another server · Keeping your place…');return;}
    var source=qualitySources.find(function(s){return s!==currentQuality&&s.label===(currentQuality&&currentQuality.label)&&recoveryTried.indexOf(s)<0;})||qualitySources.find(function(s){return s!==currentQuality&&recoveryTried.indexOf(s)<0;});
    if(source&&qualityResolver){recovering=true;recoveryTried.push(source);var token=++recoveryToken,my=++generation;stopBackend();$('player-loading-text').textContent='Trying another source…';$('player-loading').classList.remove('hidden');status('Recovering playback · Keeping your place…');Promise.resolve().then(function(){return qualityResolver(source);}).then(function(urls){if(!P.open||token!==recoveryToken||my!==generation)return;recovering=false;if(!urls||!urls.length){error();return;}currentQuality=source;if(recoveryTried.indexOf(source)<0)recoveryTried.push(source);list=urls;server=0;loadPreviews(urls.previewTrack||(media&&media.previewTrack));load(paused);},function(){if(P.open&&token===recoveryToken&&my===generation){recovering=false;error();}});return;}
    failed=true;ready=false;progressReady=false;generation++;clearTimeout(stallTimer);
    stopBackend();
    $('player-loading').classList.add('hidden');
    var choose=qualityResolver&&qualitySources.length;
    status(choose?'Sources unavailable. Press OK to choose a quality, or Back to return.':'Sources unavailable. Press OK to retry, or Back to return.');
    $('retry-video').textContent=choose?'Choose quality':'Retry';
    $('retry-video').classList.remove('hidden');show();
  }
  function buffering(){clearTimeout(stallTimer);var my=generation;stallTimer=setTimeout(function(){if(P.open&&my===generation&&!P.paused&&!document.hidden)error();},20000);}
  function stopBackend(){ready=false;if(av){try{av.stop();}catch(_){}try{av.close();}catch(_){}}else{$('video').pause();$('video').removeAttribute('src');$('video').load();}}
  function applyPause(){try{if(av){if(!backendStarted){av.play();backendStarted=true;if(P.paused)av.pause();}else av[P.paused?'pause':'play']();}else if(P.paused)$('video').pause();else{var my=generation;$('video').play().catch(function(){if(P.open&&my===generation&&!P.paused)error();});}}catch(_){status('The player is busy. Please try again.');}}
  function commitSeek(){
    seekTimer=null;if(!P.open||!ready||seeking||target===null)return;
    var destination=target,my=generation,serial=++seekSerial;seeking=true;status('Seeking to '+fmt(destination)+'…');show();
    // AVPlay forbids overlapping operations until either seek callback returns.
    function finish(ok){if(my!==generation||serial!==seekSerial||!P.open)return;clearTimeout(seekWatch);seeking=false;
      if(seekErrorPending){
        seekErrorPending=false;
        if(closeRequested)P.close();else error();
        return;
      }
      if(ok){actual=destination;position=destination;settleUntil=Date.now()+1200;}else{position=actual;target=null;}
      if(closeRequested){P.close();return;}
      if(ok&&target!==null&&Math.abs(target-destination)>.05){seekTimer=setTimeout(commitSeek,180);return;}
      target=null;$('seek-preview').classList.add('hidden');progressReady=true;applyPause();saveProgress(true);status(ok?(P.paused?'Paused':'Playing'):'Could not seek this source. Playback position was kept.');$('player-loading').classList.add('hidden');drawTime();show();
    }
    seekWatch=setTimeout(function(){if(my===generation&&serial===seekSerial&&seeking){status(closeRequested?'Waiting for the player to finish seeking before closing…':'Still seeking to '+fmt(destination)+'…');show();}},12000);
    try{if(av)av.seekTo(Math.round(destination*1000),function(){finish(true);},function(){finish(false);});else{var v=$('video');v.onseeked=function(){v.onseeked=null;finish(true);};v.currentTime=destination;}}catch(_){finish(false);}
  }
  function seekBy(seconds){
    if(!seeking){try{if(av){var d=av.getDuration()/1000;if(d>0)duration=d;}else duration=$('video').duration||0;}catch(_){} }
    if(!(duration>1&&isFinite(duration))){status('Seeking is not available until the video duration is known.');show();return;}
    target=Math.max(1,Math.min(duration-1,(target===null?position:target)+seconds));status('Seek to '+fmt(target));drawTime();show();showPreview();clearTimeout(seekTimer);if(!seeking)seekTimer=setTimeout(commitSeek,240);
  }
  function load(pauseState){
    recoveryToken++;recovering=false;
    clearTimeout(stallTimer);var my=++generation;$('player-loading-text').textContent='Preparing video…';progressReady=false;lastSaved=0;completed=false;backendStarted=false;resetSeek();stopBackend();failed=false;P.paused=!!pauseState;position=0;actual=0;duration=0;$('player-loading').classList.remove('hidden');$('retry-video').classList.add('hidden');status('Server '+(server+1));show();
    var timeout=setTimeout(function(){if(P.open&&my===generation&&!ready)error();},25000);
    function currentError(){if(my===generation&&P.open)error();}
    function started(){if(my!==generation||!P.open)return;clearTimeout(timeout);ready=true;if(window.TVExperience)TVExperience.rememberQuality(currentQuality);$('player-loading').classList.add('hidden');status(P.paused?'Paused':'Playing');if(resumeAt>0&&duration>1){target=Math.max(1,Math.min(duration-1,resumeAt));commitSeek();return true;}progressReady=true;if(media&&resumeAt===0)WatchHistory.remove(media.url);return false;}
    if(av){try{av.open(list[server]);av.setDisplayRect(0,0,1920,1080);try{av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');}catch(_){}
      av.setListener({onbufferingstart:function(){if(P.open&&my===generation){buffering();$('player-loading-text').textContent=ready?'Buffering…':'Preparing video…';$('player-loading').classList.remove('hidden');}},onbufferingcomplete:function(){if(my===generation)clearTimeout(stallTimer);if(my===generation&&ready)$('player-loading').classList.add('hidden');},oncurrentplaytime:function(ms){if(my!==generation||!P.open)return;actual=ms/1000;if(!seeking&&target===null&&(Date.now()>settleUntil||Math.abs(actual-position)<3))position=actual;},onstreamcompleted:function(){if(my===generation)ended();},onerror:currentError,onsubtitlechange:function(ms,text){if(my!==generation||!P.open||!subtitleEnabled)return;clearTimeout(subtitleTimer);$('player-subtitle').textContent=String(text||'').replace(/<[^>]*>/g,'');subtitleTimer=setTimeout(function(){$('player-subtitle').textContent='';},Math.max(500,Math.min(60000,+ms||4000)));},onevent:function(){}});
      av.prepareAsync(function(){if(my!==generation||!P.open)return;duration=av.getDuration()/1000;if(!started())applyPause();},currentError);
    }catch(_){currentError();}}
    else{var v=$('video');v.onloadedmetadata=function(){if(my!==generation)return;duration=v.duration||0;if(!started())applyPause();};v.onplaying=function(){if(my===generation)clearTimeout(stallTimer);if(my===generation)$('player-loading').classList.add('hidden');};v.onwaiting=function(){if(my!==generation||!P.open)return;buffering();$('player-loading-text').textContent='Buffering…';$('player-loading').classList.remove('hidden');};v.onerror=currentError;v.onended=function(){if(my===generation&&P.open)ended();};v.src=list[server];}
  }
  P.start=function(title,urls,done,options){options=options||{};if(window.FPWork)FPWork.urgent(options.post);recoveryToken++;recovering=false;recoveryTried=options.quality?[options.quality]:[];closePicker();closeOptions();controlsFocus=false;controlIndex=0;pendingAction=null;qualitySources=options.qualitySources||[];currentQuality=options.quality||null;qualityResolver=options.resolveQuality||null;nextAction=options.onNext||null;subtitleEnabled=false;$('player-subtitle').textContent='';pendingEpisode=null;selectEpisode=options.onEpisode||null;media=options.post||null;resumeAt=Number.isFinite(options.resume)?Math.max(0,options.resume):0;list=urls;server=0;P.done=done;P.open=true;av=window.webapis&&webapis.avplay?webapis.avplay:null;$('video').style.display=av?'none':'block';document.documentElement.classList.toggle('av',!!av);document.body.classList.add('playing');$('player').classList.remove('hidden');$('player-title').textContent=media&&media.seriesTitle?media.seriesTitle:title;
    var subtitle=document.getElementById('player-meta');
    if(!subtitle){subtitle=document.createElement('div');subtitle.id='player-meta';$('osd').appendChild(subtitle);}
    var number=String(media&&media.sub||'').match(/^(\d+)\s*-\s*(\d+)$/);
    subtitle.textContent=number?'Season '+number[1]+' · Episode '+number[2]:media&&media.seriesTitle?title:'';
    Array.prototype.forEach.call($('player-controls').querySelectorAll('button'),function(b){TVUI.controlLabel(b,b.dataset.action,b.dataset.controlLabel||b.textContent);});var episode=!!(media&&/\/episodes?\//.test(media.url));['episodes','next'].forEach(function(action){$('player-controls').querySelector('[data-action="'+action+'"]').classList.toggle('hidden',!episode||!selectEpisode);});$('player-controls').querySelector('[data-action="quality"]').classList.toggle('hidden',!qualityResolver||!qualitySources.length);loadPreviews(urls.previewTrack||(media&&media.previewTrack));$('player').querySelector('.player-hint').textContent=(media&&/\/episodes?\//.test(media.url)?'↑ Episodes · ':'')+'OK Play / Pause · ◀ ▶ Seek 10s · ↓ Controls · Back Return · Stop Close';load();ticker=setInterval(tick,500);};
  P.close=function(){if(!P.open)return;if(seeking){closeRequested=true;target=null;clearTimeout(seekTimer);status('Finishing seek before returning…');show();return;}
    // A debounce timer is only a proposed seek. Persist the last confirmed
    // playhead, including a first hop that finished before a queued seek.
    clearTimeout(seekTimer);target=null;
    saveProgress(true);closePicker();closeOptions();previewRequest++;clearTimeout(subtitleTimer);$('player-subtitle').textContent='';P.open=false;generation++;recoveryToken++;recovering=false;clearTimeout(stallTimer);resetSeek();stopBackend();clearInterval(ticker);clearTimeout(hideTimer);document.documentElement.classList.remove('av');document.body.classList.remove('playing');$('player').classList.add('hidden');var next=pendingEpisode,select=selectEpisode,action=pendingAction;pendingAction=null;pendingEpisode=null;if(P.done)P.done({completed:completed,post:media,quality:currentQuality});if(next&&select)select(next);else if(action)action();};
  P.key=function(k){
    if(!P.open)return false;if(closeRequested)return true;
    if(failed&&k===13&&!optionsOpen()&&!pickerOpen())controlsFocus=false;
    if(optionsOpen()){if(k===10009||k===27||k===8){closeOptions();show();}else if(k===38||k===40)optionFocus(optionIndex+(k===38?-1:1));else if(k===13&&optionRows[optionIndex])optionRows[optionIndex].fn();else if(k===413)P.close();return true;}
    if(pickerOpen()){if(k===10009||k===27||k===8){closePicker();show();}else if(seasonFocus>=0){if(k===37||k===39)pickerSeasonFocus(seasonFocus+(k===37?-1:1));else if(k===13){var tab=$('episode-picker-seasons').querySelectorAll('button')[seasonFocus];if(tab)tab.click();}else if(k===40){seasonFocus=-1;Array.prototype.forEach.call($('episode-picker-seasons').querySelectorAll('button'),function(b){b.classList.remove('focus');});pickerFocus(episodeIndex);}}else if(k===37||k===39)pickerFocus(episodeIndex+(k===37?-1:1));else if(k===38)pickerSeasonFocus(0);else if(k===40){closePicker();show();}else if(k===13)chooseEpisode(episodeIndex);if(k===413)P.close();return true;}
    if(controlsFocus&&!$('osd').classList.contains('off')){if(k===37||k===39){controlIndex=Math.max(0,Math.min(controlButtons().length-1,controlIndex+(k===37?-1:1)));syncControls();show();return true;}if(k===13){var b=controlButtons()[controlIndex];if(b)controlAction(b.dataset.action);return true;}if(k===38){controlsFocus=false;syncControls();}else if(k===40){controlsFocus=false;syncControls();return true;}}
    if(k===40){controlsFocus=true;syncControls();show();return true;}
    if(k===38&&media&&/\/episodes?\//.test(media.url)&&selectEpisode){openPicker();return true;}
    if(k===10009||k===27||k===8){controlsFocus=false;syncControls();if(seeking||target!==null){P.close();}else if(!$('osd').classList.contains('off')&&!failed){$('osd').classList.add('off');$('player').classList.remove('controls-visible');clearTimeout(hideTimer);}else P.close();return true;}
    if(k===413){P.close();return true;}show();if(closeRequested)return true;
    if(k===13&&failed){
      if(qualityResolver&&qualitySources.length)qualityMenu();
      else{server=0;load(P.paused);}
      return true;
    }
    if(failed||!ready)return true;
    if(k===13||k===10252||k===415||k===19){P.paused=k===19?true:k===415?false:!P.paused;if(!seeking)applyPause();if(P.paused)saveProgress(true);status(P.paused?'Paused':'Playing');syncControls();}
    else if(k===37||k===39||k===412||k===417)seekBy(k===37||k===412?-10:10);
    return true;
  };
  document.addEventListener('visibilitychange',function(){if(document.hidden){saveProgress(true);if(optionsOpen())closeOptions();}});window.addEventListener('pagehide',function(){saveProgress(true);});
  Array.prototype.forEach.call($('player-controls').querySelectorAll('button'),function(b){b.onclick=function(){if(P.open)controlAction(b.dataset.action);};});
  $('retry-video').onclick=function(){P.key(13);};
})();
