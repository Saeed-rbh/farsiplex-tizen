/* Device-local progress, keyed by public title page rather than expiring media URL. */
(function(){
  'use strict';
  var H=window.WatchHistory={},key='farsiplex.progress.v1';
  function identity(u){try{var x=new URL(u);return ((x.hostname==='farsiplex.com'&&/^\/(movie|episode)\/[^/]+\/?$/.test(x.pathname))||(x.hostname==='farsiland.com'&&/^\/(movies|episodes)\/[^/]+\/?$/.test(x.pathname)))?'https://'+x.hostname+x.pathname.replace(/\/?$/,'/'):null;}catch(_){return null;}}
  // Keep a usable page URL in storage; compare stable same-site permalinks.
  function stable(u){var id=identity(u);return id&&id.replace(/^(https:\/\/farsiplex\.com\/(?:movie|episode)\/[^/]+?)-[a-f0-9]{8}\/$/i,'$1/');}
  function same(a,b){var k=stable(a);return k!==null&&k===stable(b);}

  // Cache by the serialized value. Direct edits, imports, storage events and
  // failed writes all leave the next lookup tied to what actually persisted.
  function historyIndex(storageKey,valid){
    var previous=null,rows,byUrl;
    return function(){
      var raw;
      try{raw=(window.FPStore?FPStore.raw(storageKey):localStorage.getItem(storageKey))||'[]';}
      catch(_){raw='[]';}
      if(raw!==previous){
        previous=raw;rows=[];byUrl=Object.create(null);
        var parsed;
        try{parsed=JSON.parse(raw);}catch(_){parsed=[];}
        if(Array.isArray(parsed)){
          parsed.filter(function(p){return p&&Number.isFinite(p.updated)&&valid(p);})
            .sort(function(a,b){return b.updated-a.updated;}).forEach(function(p){
              var id=stable(p.url);
              if(!id||byUrl[id])return;
              byUrl[id]=p;rows.push(p);
            });
        }
      }
      return {rows:rows,byUrl:byUrl};
    };
  }
  var progress=historyIndex(key,function(p){
    return typeof p.title==='string'&&Number.isFinite(p.position)&&p.position>=5;
  });
  function copy(p){return Object.assign({},p);}
  function read(){return progress().rows.map(copy);}
  function write(a){try{window.FPStore?FPStore.write(key,a.slice(0,100)):localStorage.setItem(key,JSON.stringify(a.slice(0,100)));return true;}catch(_){return false;}}
  H.list=read;
  H.continueList=function(){
    var seen=Object.create(null);
    // Progress is already sorted newest first. A separate current-episode
    // pointer can become stale on removal, completion or a failed save.
    return read().filter(function(p){
      var group=stable(p.url);
      if(p.seriesUrl){
        try{group=FP.permalinkKey(p.seriesUrl);}catch(_){p.seriesUrl='';}
      }
      if(seen[group])return false;
      seen[group]=true;return true;
    });
  };
  H.attachParent=function(post){if(!post.seriesUrl)return;var a=read();a.forEach(function(p){if(same(p.url,post.url)){p.seriesUrl=post.seriesUrl;p.seriesTitle=post.seriesTitle;}});write(a);};
  H.linkSeries=function(series){var known={};(series.episodes||[]).forEach(function(ep){known[stable(ep.url)]=true;ep.seriesUrl=series.url;ep.seriesTitle=series.title;});var a=read(),changed=false;a.forEach(function(p){if(known[stable(p.url)]){p.seriesUrl=series.url;p.seriesTitle=series.title;changed=true;}});if(changed)write(a);};
  H.get=function(u){var row=progress().byUrl[stable(u)];return row?copy(row):null;};
  H.remove=function(u){u=identity(u);return write(read().filter(function(p){return !same(p.url,u);}));};
  H.save=function(post,position,duration){var u=post&&identity(post.url);if(!u||!Number.isFinite(position)||position<5)return false;
    duration=Number.isFinite(duration)&&duration>0?duration:0;
    if(duration&&duration-position<=Math.min(30,duration*.02))return H.complete(post);
    var p={url:u,title:String(post.title||'Untitled').slice(0,300),image:typeof post.image==='string'?post.image:'',backdrop:typeof post.backdrop==='string'?post.backdrop:'',sub:post.sub||'',seriesUrl:post.seriesUrl||'',seriesTitle:post.seriesTitle||'',position:position,duration:duration,updated:Date.now()},a=read().filter(function(x){return !same(x.url,u);});a.unshift(p);return write(a);
  };

  var watchedKey='farsiplex.watched.v1';
  var watched=historyIndex(watchedKey,function(p){return /\/episodes?\//.test(p.url);});
  H.isWatched=function(u){return !!watched().byUrl[stable(u)];};
  H.markWatched=function(post,value){
    var u=post&&identity(post.url);
    if(!u||!/\/episodes?\//.test(u))return false;
    var index=watched(),previous=index.byUrl[stable(u)];
    var a=index.rows.filter(function(p){return p!==previous;});
    if(value)a.unshift({url:u,updated:Date.now()});
    try{
      localStorage.setItem(watchedKey,JSON.stringify(a.slice(0,1000)));
      if(value&&H.get(u)&&!H.remove(u)){
        localStorage.setItem(watchedKey,JSON.stringify(index.rows));
        return false;
      }
      return true;
    }catch(_){return false;}
  };
  H.complete=function(post){
    if(!post)return false;
    return /\/episodes?\//.test(post.url)?H.markWatched(post,true):H.remove(post.url);
  };
  H.time=function(s){s=Math.max(0,Math.floor(s));return(s>=3600?Math.floor(s/3600)+':':'')+(s>=3600?('0'+Math.floor(s/60)%60).slice(-2):Math.floor(s/60))+':'+('0'+s%60).slice(-2);};
})();
