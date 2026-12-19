/* Public catalog title matching. Query retries are separate from identity checks. */
(function () {
  'use strict';
  var S = window.FPSearch = {};

  function clean(value) {
    return String(value || '').normalize('NFKC')
      .replace(/[\u0640\u064b-\u065f\u0670\u200d-\u200f\ufeff]/g, '')
      .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ةۀ]/g, 'ه')
      .replace(/[٠-٩۰-۹]/g, function (c) { return String(c.charCodeAt(0) & 15); })
      .replace(/\s+/g, ' ').trim();
  }
  S.normalize = function (text) { return clean(text).replace(/[\s\u200c]+/g, ' ').trim(); };

  // Query the ordinary spelling first. Try at most two alternatives after a miss.
  S.terms = function (text) {
    var q = S.normalize(text), terms = [];
    function add(s) { if (s && terms.indexOf(s) < 0 && terms.length < 3) terms.push(s); }
    add(q);
    var compact = clean(text);
    if (compact.indexOf('\u200c') !== -1) {
      add(compact);
      add(compact.replace(/\u200c/g, ''));
    }
    add(q.replace(/[آأإ]/g, 'ا').replace(/ئ/g, 'ی').replace(/ؤ/g, 'و'));
    add(q.replace(/(^|\s)ا(?=[آ-ی])/g, '$1آ'));
    if (/[آ-ی]/.test(q)) {
      add(q.replace(/[0-9]/g, function (c) { return '۰۱۲۳۴۵۶۷۸۹'[+c]; }));
      add(q.replace(/ی/g, 'ي').replace(/ک/g, 'ك'));
    }
    return terms;
  };

  // Do not transliterate, substring-match, or assume two seasons are interchangeable.
  S.key = function (s) {
    return S.normalize(s).toLowerCase().replace(/[\s\-_:،,.!؟?'’"()]+/g, '');
  };
  S.canonical = function (p) {
    // Some older pages flatten the translation and the original name into one
    // label. Only use the trailing name if the published slug corroborates it.
    var label = p.title || '', key = S.key(label);
    if (label.indexOf('/') < 0) return key;
    var tail = label.match(/\/[^/]*[\u0600-\u06ff]\s+([A-Za-z][^/]*)$/);
    var slug = new URL(p.url).pathname.split('/').filter(Boolean).pop() || '';
    if (tail && S.key(tail[1]) === S.key(slug.replace(/-[a-f0-9]{8}$/i, ''))) return S.key(tail[1]);
    return key;
  };
  S.names = function (p) {
    var values = [p.title, p.originalTitle, p.fullTitle].concat(p.aliases || []);
    return values.filter(function (v, i) {
      return typeof v === 'string' && !!S.key(v) && values.indexOf(v) === i;
    });
  };
  S.matches = function (a, b) {
    var keys = S.names(a).map(S.key);
    return S.names(b).some(function (s) { return keys.indexOf(S.key(s)) !== -1; });
  };
  S.listedYear = function (p) {
    var m = String(p.listedYear || p.sub || '').trim().match(/^(?:19|20)\d{2}$/);
    return m ? +m[0] : null;
  };
  S.conflict = function (a, b) {
    var first = S.listedYear(a), second = S.listedYear(b);
    return !!(first && second && first !== second);
  };
})();
