/* Switch sources only after checking the published title, type, year and episode. */
(function () {
  'use strict';
  if (window.FP_DISABLE_EXTRA_SOURCE) return;
  var C = window.TitleProviders = {}, search = window.FPSearch;
  var origins = {FarsiPlex:'https://farsiplex.com', Farsiland:'https://farsiland.com'};

  function kind(p) {
    var path = new URL(p.url).pathname;
    if (/^\/episodes?\//.test(path)) return 'episode';
    if (/^\/tvshows?\//.test(path)) return 'series';
    if (/^\/movies?\//.test(path)) return 'movie';
    return '';
  }
  function from(p, origin) {
    var u = new URL(p.url);
    return u.origin === origin && !u.username && !u.password;
  }
  function year(p) {
    return Number.isFinite(p._releaseNumber) ? new Date(p._releaseNumber).getUTCFullYear() : null;
  }
  function sameYear(a, b) {
    if (search.conflict(a,b)) return false;
    var x = year(a), y = year(b);
    // The catalog's release year and the detail page's date are distinct fields.
    if (x && y) return x === y;
    return !!(search.listedYear(a) && search.listedYear(b));
  }
  function unique(rows) {
    var seen = Object.create(null);
    return rows.filter(function (p) {
      var key = FP.permalinkKey(p.url);
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }
  function info(p) {
    var title = p.fullTitle || p.title || '';
    var m = title.match(/^(.*?)\s*(?:SE?\s*0*(\d+)\s*)?EP(?:ISODE)?\s*0*(\d+)(?:\s*:\s*\d+x\d+)?\s*$/i)
      || title.match(/^(.*?)\s*:\s*(\d+)x(\d+)\s*$/i);
    var n = String(p.sub || '').match(/^(\d+)\s*-\s*(\d+)$/) || String(p.sub || '').match(/S(\d+)\s*E(\d+)/i);
    return {
      title:p.seriesTitle && p.seriesTitle !== 'Series' ? p.seriesTitle : m ? m[1] : '',
      season:p.seasonNumber || (n ? +n[1] : m && m[2] ? +m[2] : null),
      episode:p.episodeNumber || (n ? +n[2] : m ? +m[3] : null)
    };
  }
  function error() {
    return new Error('This source has not listed a verified matching title or episode. Choose the other source or Back.');
  }
  async function load(candidate, origin) {
    var data = await FP.detail(candidate);
    if (!from(data,origin) || kind(data) !== kind(candidate) || data.hasPublishedTitle === false) throw error();
    return Object.assign({}, candidate, data);
  }
  function sameEpisode(x, id) {
    return !!(id.season && id.episode && x.season === id.season && x.episode === id.episode);
  }
  // Only use the published episode feed if no parent listing exists. Never use it
  // to override an ambiguous title, a different year, or a conflicting season.
  async function episodeFeed(origin, parent, id) {
    if (!id.season || !id.episode) throw error();
    var feed = await FP.list(origin + (origin === origins.FarsiPlex ? '/episode/' : '/episodes-15/'));
    var rows = unique(feed.posts.filter(function (p) {
      var x = info(p);
      return from(p,origin) && kind(p) === 'episode' && search.matches({title:x.title},parent)
        && x.episode === id.episode && (!x.season || x.season === id.season);
    }));
    if (window.FPDiagnostics) FPDiagnostics('episode-feed',{total:feed.posts.length,matches:rows.length});
    if (!rows.length || rows.length > 3) throw error();
    var checks = await Promise.all(rows.map(async function (row) {
      var detail = await load(row,origin);
      var x = info(detail);
      return search.matches({title:x.title},parent) && sameEpisode(x,id) ? detail : null;
    }));
    var matches = checks.filter(Boolean);
    if (matches.length !== 1) throw error();
    return matches[0];
  }
  C.label = function (p) { return from(p,origins.Farsiland) ? 'Farsiland' : 'FarsiPlex'; };
  C.select = async function (post, provider) {
    var origin = origins[provider];
    if (provider !== 'FarsiPlex' && provider !== 'Farsiland') throw error();
    if (from(post,origin)) return post;
    var type = kind(post), episode = type === 'episode', id = episode && info(post);
    var parent = post;
    if (episode) {
      if (!id.season || !id.episode) throw error();
      parent = {title:id.title};
      if (post.seriesUrl) {
        var ref = {url:post.seriesUrl,title:id.title};
        if (!from(ref,new URL(post.url).origin) || kind(ref) !== 'series') throw error();
        parent = await FP.detail(ref);
        if (id.title && !search.matches({title:id.title},parent)) throw error();
      }
    }
    if (!type || !parent.title) throw error();
    var queries = [search.normalize(parent.title)];
    var original = search.normalize(parent.originalTitle);
    if (original && original !== queries[0]) queries.push(original);
    else queries = search.terms(parent.title).slice(0,2);
    var targetType = episode ? 'series' : type;
    for (var i = 0; i < queries.length; i++) {
      var results = await FP.list(origin + '/?s=' + encodeURIComponent(queries[i]));
      var rows = unique(results.posts.filter(function (p) {
        return from(p,origin) && kind(p) === targetType && search.matches(p,parent);
      }));
      if (window.FPDiagnostics) FPDiagnostics('provider-search',{provider:provider,total:results.posts.length,matches:rows.length});
      if (!rows.length) continue;
      rows = rows.filter(function (row) { return !search.conflict(row,parent); });
      if (rows.length !== 1) throw error();
      var chosen = await load(rows[0],origin);
      // Only use the detail page's own names for the final check. Result-card
      // translations can help locate a candidate but cannot validate it.
      if (!search.matches({title:chosen.title,originalTitle:chosen.originalTitle},parent) ||
          !sameYear(parent,chosen)) throw error();
      if (!episode) return chosen;
      var episodes = unique((chosen.episodes || []).filter(function (ep) {
        return from(ep,origin) && kind(ep) === 'episode' && sameEpisode(info(ep),id);
      }));
      if (episodes.length !== 1) throw error();
      var selected = await load(episodes[0],origin);
      var numbers = info(selected);
      if (!sameEpisode(numbers,id) ||
          (selected.seriesUrl && FP.permalinkKey(selected.seriesUrl) !== FP.permalinkKey(chosen.url)) ||
          (numbers.title && !search.matches({title:numbers.title},chosen))) throw error();
      return selected;
    }
    if (episode) return episodeFeed(origin,parent,id);
    throw error();
  };
})();
