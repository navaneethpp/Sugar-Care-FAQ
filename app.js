/* SugarCARE Help Desk
 * All content lives in data/faq.json, data/clinics.json and data/lab-tests.json.
 * This file only shows that content. You should not need to edit it to change text or prices.
 */
(function () {
  'use strict';

  var FILES = { faq: 'data/faq.json', clinics: 'data/clinics.json', labs: 'data/lab-tests.json' };
  var DATA = null;
  var S = { lang: 'both', theme: 'system', clinic: '', labQuery: '', labGroup: '', open: {} };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // ---------- small helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function store(key, val) {
    try { if (val === undefined) return localStorage.getItem('scHelp.' + key); localStorage.setItem('scHelp.' + key, val); } catch (e) { return null; }
  }
  function rupees(n) { return '₹' + Number(n).toLocaleString('en-IN'); }
  function phoneFmt(p) { p = String(p).replace(/\D/g, ''); return p.length === 10 ? p.slice(0, 5) + ' ' + p.slice(5) : p; }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFC'); }

  // text with "\n" lines; lines starting "- " become a bullet list
  function richText(text, query) {
    var lines = String(text || '').split('\n');
    var out = '', inList = false;
    lines.forEach(function (line) {
      var t = line.trim();
      if (!t) return;
      if (/^[-•]\s+/.test(t)) {
        if (!inList) { out += '<ul>'; inList = true; }
        out += '<li>' + hl(t.replace(/^[-•]\s+/, ''), query) + '</li>';
      } else {
        if (inList) { out += '</ul>'; inList = false; }
        out += '<p>' + hl(t, query) + '</p>';
      }
    });
    if (inList) out += '</ul>';
    return out;
  }
  // highlight search words (safe: escape first)
  function hl(text, query) {
    var safe = esc(text);
    var toks = tokens(query).filter(function (t) { return t.length > 1; });
    if (!toks.length) return safe;
    toks.sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp('(' + toks.map(function (t) { return esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta); toast(ok ? 'Copied — paste it in WhatsApp' : 'Could not copy. Select the text and copy it.');
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast('Copied — paste it in WhatsApp'); }, fallback);
    } else fallback();
  }
  function plain(text) { return String(text || '').replace(/^\s*-\s+/gm, '• '); }

  // ---------- loading ----------
  function lineOf(text, pos) { return text.slice(0, pos).split('\n').length; }
  function load(name) {
    return fetch(FILES[name], { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(FILES[name] + ' could not be opened (error ' + r.status + ').');
      return r.text();
    }).then(function (text) {
      try { return JSON.parse(text); } catch (e) {
        var m = /position (\d+)/.exec(e.message); var line = m ? lineOf(text, +m[1]) : null;
        throw new Error(FILES[name] + ' has a typing mistake' + (line ? ' near line ' + line : '') +
          '. Check for a missing comma, quote or bracket on that line or the line above. (' + e.message + ')');
      }
    });
  }

  function start() {
    var saved = store('lang'); if (saved === 'ml' || saved === 'en' || saved === 'both') S.lang = saved;
    var th = store('theme'); if (th === 'light' || th === 'dark') S.theme = th;
    applyTheme();
    $$('.theme button').forEach(function (b) {
      b.addEventListener('click', function () { S.theme = b.getAttribute('data-theme-set'); store('theme', S.theme); applyTheme(); });
    });
    var sc = store('clinic'); if (sc) S.clinic = sc;
    applyLang();
    if (location.protocol === 'file:') {
      showError(['This page must be opened through the website link (or a local server), not by double-clicking index.html.',
        'For a quick local check run:  python3 -m http.server  in this folder, then open http://localhost:8000']);
      return;
    }
    Promise.all([load('faq'), load('clinics'), load('labs')]).then(function (r) {
      DATA = { faq: r[0], clinics: r[1], labs: r[2] };
      validate();
      buildIndex();
      renderNav();
      renderFoot();
      bindGlobal();
      route();
    }).catch(function (e) { showError([e.message]); });
  }
  function showError(lines) {
    $('#view').innerHTML = '<div class="notice err" role="alert"><p><b>The help desk could not load.</b></p>' +
      lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>';
  }
  // light checks so a typo in the data shows up clearly instead of silently
  var WARN = [];
  function validate() {
    var depIds = {}; (DATA.faq.departments || []).forEach(function (d) { depIds[d.id] = 1; });
    var cl = {}; (DATA.clinics.clinics || []).forEach(function (c) { cl[c.id] = 1; });
    var seen = {};
    (DATA.faq.questions || []).forEach(function (q) {
      if (seen[q.id]) WARN.push('faq.json: question id "' + q.id + '" is used twice.');
      seen[q.id] = 1;
      (q.depts || []).forEach(function (d) { if (!depIds[d]) WARN.push('faq.json: question ' + q.id + ' points to a section "' + d + '" that does not exist.'); });
      if (['green', 'amber', 'red'].indexOf(q.status) < 0) WARN.push('faq.json: question ' + q.id + ' has status "' + q.status + '" (use green, amber or red).');
    });
    (DATA.labs.tests || []).forEach(function (t) {
      Object.keys(t.prices || {}).forEach(function (c) { if (!cl[c]) WARN.push('lab-tests.json: test "' + t.name + '" has a price for clinic "' + c + '", which is not in clinics.json.'); });
    });
  }

  // ---------- search ----------
  var STOP = { ethra: 1, enthaanu: 1, aano: 1, undo: 1, und: 1, venno: 1, the: 1, is: 1, a: 1, an: 1, of: 1, for: 1, what: 1, how: 1, much: 1, to: 1, in: 1, at: 1, and: 1, i: 1, can: 1, do: 1, does: 1, my: 1, me: 1, ano: 1, entha: 1, ennu: 1, kazhikkamo: 1, kazhikkaamo: 1, cheyyumo: 1, pattumo: 1, varamo: 1, kudikkamo: 1 };
  var PRICEW = { rate: 1, price: 1, cost: 1, charge: 1, roopa: 1, rs: 1, 'നിരക്ക്': 1, 'വില': 1, 'രൂപ': 1, fees: 1, fee: 1 };
  var INDEX = [];
  function tokens(q) { return norm(q).replace(/[?.,!:;()"'\/\\+]/g, ' ').split(/\s+/).filter(Boolean); }
  function buildIndex() {
    INDEX = [];
    DATA.faq.questions.forEach(function (q, i) {
      INDEX.push({ kind: 'q', ref: q, title: norm(q.q_ml + ' ' + q.q_en + ' ' + q.keywords), body: norm(q.a_ml + ' ' + q.a_en + ' ' + (q.note || '')) });
    });
    DATA.labs.tests.forEach(function (t) {
      INDEX.push({ kind: 't', ref: t, title: norm(t.name + ' ' + t.ml + ' ' + t.aka + ' test lab rate price'), body: norm(t.group) });
    });
    DATA.clinics.clinics.forEach(function (c) {
      INDEX.push({ kind: 'c', ref: c, title: norm(c.name_en + ' ' + c.name_ml + ' ' + c.id + ' ' + c.district + ' clinic location address map'),
        body: norm(c.address_en + ' ' + c.address_ml + ' ' + c.doctors.map(function (d) { return d.name; }).join(' ') + ' ' + c.reach_en + ' ' + c.dietitians) });
    });
  }
  function lev1(a, b) { // true if one typo apart (one letter wrong, missing, extra, or two letters swapped)
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) {
      var d = []; for (var x = 0; x < a.length; x++) if (a[x] !== b[x]) d.push(x);
      if (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]) return true;
    }
    var i = 0, j = 0, e = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++e > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return e + (a.length - i) + (b.length - j) <= 1;
  }
  function tokScore(tok, text) {
    if (text.indexOf(tok) >= 0) return 1;
    if (tok.length >= 5) {
      var words = text.split(/[\s,.\-()\/:]+/);
      for (var k = 0; k < words.length; k++) if (words[k].length >= 4 && lev1(tok, words[k])) return 0.7;
    }
    return 0;
  }
  function search(q) {
    var toks = tokens(q); if (!toks.length) return [];
    var res = [];
    INDEX.forEach(function (it) {
      var score = 0, hitReal = false;
      toks.forEach(function (t) {
        var w = STOP[t] ? 0.2 : 1;
        var s = Math.max(tokScore(t, it.title) * 2, tokScore(t, it.body));
        if (s && !STOP[t] && !(it.kind === 't' && PRICEW[t])) hitReal = true;
        if (s && it.kind === 't' && PRICEW[t]) score += 0.6;
        score += s * w;
      });
      if (score > 0 && (hitReal || toks.every(function (t) { return STOP[t]; }))) res.push({ it: it, score: score });
    });
    res.sort(function (a, b) { return b.score - a.score; });
    if (res.length) { var top = res[0].score; res = res.filter(function (r) { return r.score >= Math.min(1.5, top * 0.35); }); }
    return res;
  }

  // ---------- icons (Ionicons sprite in index.html) ----------
  function ic(name) { return '<svg class="ic" aria-hidden="true" focusable="false"><use href="#ion-' + name + '"></use></svg>'; }
  // a section's "icon" in faq.json is an Ionicons name; anything not in the sprite (e.g. an emoji) is shown as text
  function deptIcon(d) { var n = String(d.icon || ''); return document.getElementById('ion-' + n) ? ic(n) : esc(n); }

  // ---------- colour theme: system (default) / light / dark ----------
  function applyTheme() {
    var root = document.documentElement;
    if (S.theme === 'light' || S.theme === 'dark') root.setAttribute('data-theme', S.theme); else root.removeAttribute('data-theme');
    $$('.theme button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === S.theme)); });
  }

  // ---------- language ----------
  function applyLang() {
    document.body.classList.remove('lang-both', 'lang-ml', 'lang-en');
    document.body.classList.add('lang-' + S.lang);
    $$('.lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === S.lang)); });
  }
  var showML = function () { return S.lang !== 'en'; };
  var showEN = function () { return S.lang !== 'ml'; };

  // ---------- nav ----------
  function deptCount(d) {
    if (d.type === 'clinics') return DATA.clinics.clinics.length;
    if (d.type === 'labprices') return DATA.labs.tests.length;
    return DATA.faq.questions.filter(function (q) { return (q.depts || []).indexOf(d.id) >= 0; }).length;
  }
  function renderNav() {
    $('#nav').innerHTML = DATA.faq.departments.map(function (d) {
      return '<li><a href="#/d/' + esc(d.id) + '" data-dept="' + esc(d.id) + '">' +
        '<span class="nav-icon" aria-hidden="true">' + deptIcon(d) + '</span>' +
        '<span class="nav-text"><span class="nav-en">' + esc(d.en) + '</span><span class="nav-ml ml" lang="ml">' + esc(d.ml) + '</span></span>' +
        '<span class="count" aria-label="' + deptCount(d) + ' items">' + deptCount(d) + '</span></a></li>';
    }).join('');
  }
  function markNav(id) {
    $$('#nav a').forEach(function (a) {
      if (a.getAttribute('data-dept') === id) { a.setAttribute('aria-current', 'page'); if (window.innerWidth <= 900) a.scrollIntoView({ block: 'nearest', inline: 'center' }); }
      else a.removeAttribute('aria-current');
    });
  }
  function renderFoot() {
    var u = [DATA.faq.updated, DATA.clinics.updated, DATA.labs.updated];
    $('#foot').innerHTML = 'For SugarCARE staff. Questions updated ' + esc(u[0]) + ' · clinics ' + esc(u[1]) + ' · lab prices ' + esc(u[2]) +
      '. Prices marked “not confirmed” must be checked with the clinic before you quote them.' +
      (WARN.length ? '<div class="notice warn" style="margin-top:10px"><p><b>Data file check:</b></p>' + WARN.map(function (w) { return '<p>' + esc(w) + '</p>'; }).join('') + '</div>' : '');
  }

  // ---------- routing ----------
  function route() {
    var h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    var parts = h.split('/');
    var q = $('#q').value.trim();
    if (q) { renderSearch(q); return; }
    if (parts[0] === 'd' && parts[1]) return renderDept(parts[1], parts[2]);
    if (parts[0] === 'q' && parts[1]) {
      var qq = findQ(parts[1]);
      if (qq) { S.open[qq.id] = true; return renderDept(qq.depts[0], qq.id); }
    }
    renderHome();
  }
  function findQ(id) { return DATA.faq.questions.filter(function (q) { return q.id === id; })[0]; }
  function dept(id) { return DATA.faq.departments.filter(function (d) { return d.id === id; })[0]; }
  function setView(html, focusMain) {
    $('#view').innerHTML = html;
    if (focusMain) { $('#main').focus({ preventScroll: true }); window.scrollTo(0, 0); }
  }

  // ---------- home ----------
  function renderHome() {
    markNav('');
    var common = ['q12', 'q18', 'q11', 'q8', 'q10', 'q37', 'q15', 'q39'].map(findQ).filter(Boolean);
    var html = '<h1>What does the caller want to know?<span class="ml" lang="ml">വിളിക്കുന്നയാൾക്ക് എന്താണ് അറിയേണ്ടത്?</span></h1>' +
      '<p class="sub">Type in the search box above, or pick a section. Tap a question to see the answer.</p>' +
      '<div class="tiles">' + DATA.faq.departments.map(function (d) {
        return '<a class="card tile" href="#/d/' + esc(d.id) + '"><span class="nav-icon" aria-hidden="true">' + deptIcon(d) + '</span>' +
          '<span class="nav-text"><span class="nav-en">' + esc(d.en) + '</span><span class="nav-ml ml" lang="ml">' + esc(d.ml) + '</span></span></a>';
      }).join('') + '</div>' +
      '<h2>Most asked</h2><div class="qlist">' + common.map(function (q) { return qItem(q, ''); }).join('') + '</div>';
    setView(html, false);
  }

  // ---------- FAQ ----------
  var STATUS = {
    green: { icon: 'checkmark-outline', en: 'Read out as written', ml: 'അതുപോലെ വായിക്കാം' },
    amber: { icon: 'alert-outline', en: 'General answer — not yet signed off; offer the dietitian / coordinator', ml: 'പൊതു മറുപടി' },
    red: { icon: 'close-outline', en: 'Health question — don’t advise. Read this, then book a coordinator call-back', ml: 'ഉപദേശം നൽകരുത്' }
  };
  function qItem(q, query) {
    var open = !!S.open[q.id];
    var n = q.id.replace(/^q/i, '');
    var st = STATUS[q.status] || STATUS.green;
    var qt = (showML() ? '<span class="q-ml ml" lang="ml">' + hl(q.q_ml, query) + '</span>' : '') +
             (showEN() ? '<span class="q-en">' + hl(q.q_en, query) + '</span>' : '');
    var panel = '';
    if (open) {
      panel = '<div class="qpanel" id="p-' + esc(q.id) + '">' +
        '<span class="status ' + esc(q.status) + '">' + ic(st.icon) + '' + esc(st.en) + '</span>' +
        (!String(q.a_ml || '').trim() && !String(q.a_en || '').trim()
          ? '<div class="notice warn"><p><b>Answer not added yet.</b> Don\'t guess — see the note below.</p></div>'
          : (showML() && String(q.a_ml || '').trim() ? answerBlock('ml', 'മലയാളം', q.a_ml, query, q.id) : '') +
            (showEN() && String(q.a_en || '').trim() ? answerBlock('en', 'English', q.a_en, query, q.id) : '')) +
        (q.note ? '<div class="staff-note"><b>For staff:</b> ' + hl(q.note, query) + '</div>' : '') +
        qLinks(q) + '</div>';
    }
    return '<div class="card qitem" data-q="' + esc(q.id) + '">' +
      '<button type="button" class="qbtn" aria-expanded="' + open + '" aria-controls="p-' + esc(q.id) + '" data-toggle="' + esc(q.id) + '">' +
      '<span class="qnum">Q' + esc(n) + '</span><span class="qtext">' + qt + '</span><span class="chev" aria-hidden="true">' + ic('chevron-forward-outline') + '</span></button>' +
      panel + '</div>';
  }
  function answerBlock(lang, label, text, query, id) {
    return '<div class="answer a-' + lang + '"' + (lang === 'ml' ? ' lang="ml"' : '') + '>' +
      '<div class="answer-head"><span class="answer-lang">' + label + '</span>' +
      '<button type="button" class="btn small" data-copy="' + esc(id) + '" data-lang="' + lang + '">Copy ' + (lang === 'ml' ? 'Malayalam' : 'English') + '</button></div>' +
      '<div class="' + (lang === 'ml' ? 'ml' : '') + '">' + richText(text, query) + '</div></div>';
  }
  function qLinks(q) {
    var l = [];
    if (q.id === 'q12' || q.id === 'q19') l.push('<a class="btn" href="#/d/labprices">' + ic('flask-outline') + 'Open lab test prices</a>');
    if (q.id === 'q5' || q.id === 'q8' || q.id === 'q10') l.push('<a class="btn" href="#/d/clinics">' + ic('location-outline') + 'Open clinic timings & directions</a>');
    if (q.id === 'q18') l.push('<a class="btn" href="#/d/fasting">' + ic('restaurant-outline') + 'See every test that needs fasting</a>');
    var here = location.hash.split('/').slice(0, 3).join('/');
    l = l.filter(function (x) { return x.indexOf('href="' + here + '"') < 0; });
    return l.length ? '<div class="links">' + l.join('') + '</div>' : '';
  }
  function renderDept(id, openQ) {
    var d = dept(id);
    if (!d) return renderHome();
    markNav(id);
    if (d.type === 'clinics') return renderClinics(openQ);
    if (d.type === 'labprices') return renderLabs(openQ);
    var qs = DATA.faq.questions.filter(function (q) { return (q.depts || []).indexOf(id) >= 0; });
    var html = '<h1>' + deptIcon(d) + ' ' + esc(d.en) + '<span class="ml" lang="ml">' + esc(d.ml) + '</span></h1>';
    if (id === 'health') html += '<div class="notice err"><p><b>Callers must not give medical advice.</b> For these questions, read the reply below and create a call-back for the coordinator. If the caller has very low sugar, dizziness, fainting, chest pain or breathlessness: tell them to go to the nearest hospital now.</p></div>';
    if (id === 'food') html += '<div class="notice warn"><p>These are general food answers. They are waiting for the dietitian\'s sign-off. For a personal diet plan, offer a dietitian visit.</p></div>';
    if (id === 'fasting') html += fastingSummary();
    html += '<div class="row-actions"><button type="button" class="btn" data-openall="' + esc(id) + '">Open all answers</button>' +
            '<button type="button" class="btn" data-closeall="' + esc(id) + '">Close all</button></div>';
    html += qs.length ? '<div class="qlist">' + qs.map(function (q) { return qItem(q, ''); }).join('') + '</div>'
                      : '<div class="card empty">No questions in this section yet. Add one in data/faq.json.</div>';
    setView(html, !openQ);
    if (openQ) { var el = $('[data-q="' + openQ + '"]'); if (el) { el.scrollIntoView({ block: 'start' }); var b = $('.qbtn', el); if (b) b.focus({ preventScroll: true }); } }
  }
  function fastingSummary() {
    var R = DATA.labs.fasting_rules || {};
    function list(kind) {
      return DATA.labs.tests.filter(function (t) { return t.fasting === kind; })
        .map(function (t) { return '<li>' + esc(t.name) + (showML() ? ' <span class="ml" lang="ml">· ' + esc(t.ml) + '</span>' : '') + '</li>'; }).join('');
    }
    function box(kind, title, cls) {
      var items = list(kind); if (!items) return '';
      return '<div class="card" style="padding:14px 16px;margin-bottom:12px"><span class="tag ' + cls + '">' + title + '</span>' +
        (showML() ? '<p class="ml" lang="ml" style="margin:8px 0 2px">' + esc(R[kind + '_ml'] || '') + '</p>' : '') +
        (showEN() ? '<p style="margin:4px 0 6px">' + esc(R[kind + '_en'] || '') + '</p>' : '') +
        '<ul style="margin:0;padding-left:22px">' + items + '</ul></div>';
    }
    return box('yes', 'Needs fasting (8–10 hours)', 'fast') + box('after_food', '2 hours after food', 'after') + box('no', 'No fasting needed', 'nofast') +
      '<p class="sub">Tests not listed here don\'t have a fasting rule yet — ask the lab. (Dr. Rakesh to confirm the full list.)</p>';
  }

  // ---------- lab prices ----------
  function clinicList() { return DATA.clinics.clinics.filter(function (c) { return c.id !== 'online'; }); }
  function clinicName(id) { var c = DATA.clinics.clinics.filter(function (x) { return x.id === id; })[0]; return c ? c.name_en : id; }
  function fastTag(f) {
    if (f === 'yes') return '<span class="tag fast">' + ic('restaurant-outline') + 'Fasting 8–10 h</span>';
    if (f === 'after_food') return '<span class="tag after">' + ic('time-outline') + '2 h after food</span>';
    if (f === 'no') return '<span class="tag nofast">' + ic('checkmark-outline') + 'No fasting</span>';
    return '<span class="tag">Fasting: not set — ask lab</span>';
  }
  function labMatches(t) {
    if (S.labGroup && t.group !== S.labGroup) return false;
    var toks = tokens(S.labQuery).filter(function (x) { return !STOP[x]; });
    if (!toks.length) return true;
    var hay = norm(t.name + ' ' + t.ml + ' ' + t.aka + ' ' + t.group);
    return toks.every(function (k) { return tokScore(k, hay) > 0; });
  }
  function renderLabs(testId) {
    if (testId) { var tt = DATA.labs.tests.filter(function (t) { return t.id === testId; })[0]; if (tt) { S.labQuery = tt.name.split(' (')[0]; S.labGroup = ''; } }
    var groups = []; DATA.labs.tests.forEach(function (t) { if (groups.indexOf(t.group) < 0) groups.push(t.group); });
    var html = '<h1>' + ic('flask-outline') + ' Lab test prices<span class="ml" lang="ml">ലാബ് ടെസ്റ്റ് നിരക്ക്</span></h1>' +
      '<p class="sub">Prices are different at each clinic. Always ask which clinic first, then quote only that clinic\'s price.</p>' +
      '<p class="step" id="step1">Step 1 · Which clinic?</p>' +
      '<div class="chips" role="group" aria-labelledby="step1">' + clinicList().map(function (c) {
        return '<button type="button" class="chip" data-clinic="' + esc(c.id) + '" aria-pressed="' + (S.clinic === c.id) + '">' + esc(c.name_en) + '</button>';
      }).join('') + '</div>' +
      '<p class="step" id="step2">Step 2 · Which test?</p>' +
      '<div class="lab-search"><label for="labq" class="sr-only">Find a test</label>' +
      '<input id="labq" type="search" autocomplete="off" placeholder="Type a test: HbA1c, sugar, cholesterol, thyroid, kidney…" value="' + esc(S.labQuery) + '"></div>' +
      '<div class="chips scroll" role="group" aria-label="Test group"><button type="button" class="chip" data-group="" aria-pressed="' + (!S.labGroup) + '">All</button>' +
      groups.map(function (g) { return '<button type="button" class="chip" data-group="' + esc(g) + '" aria-pressed="' + (S.labGroup === g) + '">' + esc(g) + '</button>'; }).join('') + '</div>' +
      '<div id="labres"></div>';
    setView(html, !testId);
    renderLabResults();
  }
  function priceBlock(t) {
    if (!S.clinic) return '<div class="price"><span class="amt none">Pick a clinic above</span></div>';
    var p = (t.prices || {})[S.clinic];
    if (p && p.price != null) return '<div class="price"><div class="amt">' + rupees(p.price) + '</div><div class="src">at ' + esc(clinicName(S.clinic)) + ' · from clinic list</div></div>';
    if (t.default_price != null) return '<div class="price"><div class="amt none">No ' + esc(clinicName(S.clinic)) + ' price yet</div><div class="src unconf">DM Pro default ' + rupees(t.default_price) + ' — not confirmed, ask the clinic</div></div>';
    return '<div class="price"><div class="amt none">No price yet</div><div class="src unconf">Ask the clinic</div></div>';
  }
  function testCard(t) {
    var p = S.clinic ? (t.prices || {})[S.clinic] : null;
    var meta = fastTag(t.fasting);
    if (p && p.where) meta += '<span class="tag' + (p.where === 'Outside lab' ? ' out' : '') + '">' + (p.where === 'Outside lab' ? ic('car-outline') + 'Sent to outside lab' : ic('home-outline') + 'Done in clinic lab') + '</span>';
    if (p && p.time) meta += '<span class="tag">' + ic('time-outline') + 'Result in ' + esc(p.time) + '</span>';
    var others = Object.keys(t.prices || {}).filter(function (c) { return c !== S.clinic; });
    return '<div class="card test">' +
      '<div class="test-name">' + esc(t.name) + (showML() ? '<span class="ml" lang="ml">' + esc(t.ml) + '</span>' : '') + '</div>' +
      priceBlock(t) + '<div class="meta">' + meta + '</div>' +
      (p && p.note ? '<div class="test-note">' + ic('warning-outline') + ' ' + esc(p.note) + '</div>' : '') +
      (others.length ? '<details class="others"><summary>Price at other clinics (' + others.length + ')</summary><table><tbody>' +
        others.map(function (c) { var o = t.prices[c]; return '<tr><td>' + esc(clinicName(c)) + (o.where === 'Outside lab' ? ' · outside lab' : '') + '</td><td>' + rupees(o.price) + '</td></tr>'; }).join('') +
        '</tbody></table><p class="sub" style="margin:6px 0 0">Only for checking — quote the caller\'s own clinic.</p></details>' : '') +
      '</div>';
  }
  function renderLabResults() {
    var box = $('#labres'); if (!box) return;
    var list = DATA.labs.tests.filter(labMatches);
    var head = '';
    if (S.clinic) {
      var have = DATA.labs.tests.filter(function (t) { return (t.prices || {})[S.clinic]; }).length;
      head = have ? '<div class="notice info"><p><b>' + esc(clinicName(S.clinic)) + ':</b> ' + have + ' tests have a price from the clinic\'s own list. ' + esc((DATA.labs.sources || {})[S.clinic] || '') + '</p></div>'
                  : '<div class="notice warn"><p><b>' + esc(clinicName(S.clinic)) + ' has not sent its price list yet.</b> The prices below are DM Pro defaults, not confirmed. Tell the caller: <span class="ml" lang="ml">“ക്ലിനിക്കിൽ ചോദിച്ച് അറിയിക്കാം”</span> (we\'ll check with the clinic and tell you), unless the clinic confirms.</p></div>';
    } else head = '<div class="notice warn"><p>Pick the caller\'s clinic in Step 1 to see prices.</p></div>';
    box.innerHTML = head + '<p class="sub" aria-live="polite">' + list.length + ' test' + (list.length === 1 ? '' : 's') + '</p>' +
      (list.length ? '<div class="tests">' + list.map(testCard).join('') + '</div>'
        : '<div class="card empty">No test matches “' + esc(S.labQuery) + '”. Try a shorter word (e.g. “sugar”, “kidney”), or <button type="button" class="btn small" data-labclear>show all tests</button></div>');
  }

  // ---------- clinics ----------
  function renderClinics(focusId) {
    var B = DATA.clinics.booking || {};
    var cs = DATA.clinics.clinics;
    var html = '<h1>' + ic('location-outline') + ' Clinics & directions<span class="ml" lang="ml">ക്ലിനിക്കുകളും വഴിയും</span></h1>' +
      '<div class="notice info">' + (showML() ? '<p class="ml" lang="ml">' + esc(B.note_ml) + '</p>' : '') + (showEN() ? '<p>' + esc(B.note_en) + '</p>' : '') + '</div>' +
      '<div class="chips" role="group" aria-label="Jump to clinic">' + cs.map(function (c) { return '<a class="chip" style="text-decoration:none;color:inherit" href="#/d/clinics/' + esc(c.id) + '">' + esc(c.name_en) + '</a>'; }).join('') + '</div>' +
      '<div class="clinics">' + cs.map(clinicCard).join('') + '</div>';
    setView(html, !focusId);
    if (focusId) { var el = document.getElementById('clinic-' + focusId); if (el) { el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); } }
  }
  function clinicCard(c) {
    var reach = '';
    if (c.reach_en || c.reach_ml) {
      reach = '<div class="reach"><div class="reach-title">' + ic('train-outline') + ' How to reach' + (c.reach_check ? ' <span class="confirm">Draft — clinic staff to confirm</span>' : '') + '</div>' +
        (showEN() && c.reach_en ? '<div>' + esc(c.reach_en) + '</div>' : '') + (showML() && c.reach_ml ? '<div class="ml" lang="ml">' + esc(c.reach_ml) + '</div>' : '') + '</div>';
    } else if (c.id !== 'online') reach = '<div class="reach"><div class="reach-title">' + ic('train-outline') + ' How to reach</div><div>Not added yet. Send the map link, or ask the clinic.</div></div>';
    var copyAddr = c.name_en + '\n' + c.address_en + (c.map ? '\nMap: ' + c.map : '');
    return '<article class="card clinic" id="clinic-' + esc(c.id) + '" tabindex="-1" aria-labelledby="h-' + esc(c.id) + '">' +
      '<div><h2 id="h-' + esc(c.id) + '">' + esc(c.name_en) + '<span class="ml" lang="ml">' + esc(c.name_ml) + '</span></h2><div class="district">' + esc(c.district) + '</div></div>' +
      '<p class="addr">' + (showEN() ? esc(c.address_en) : '') + (showML() ? '<span class="ml" lang="ml">' + esc(c.address_ml) + '</span>' : '') + '</p>' +
      c.doctors.map(function (d) { return '<div class="doc"><b>' + esc(d.name) + '</b>' + (d.qual ? '<span class="qual">' + esc(d.qual) + '</span>' : '') + d.time.split(' · ').map(function (t) { return '<div class="time">' + ic('time-outline') + ' ' + esc(t) + '</div>'; }).join('') + '</div>'; }).join('') +
      (c.dietitians ? '<div class="doc"><span class="qual">Dietitian / coordinator:</span> ' + esc(c.dietitians) + '</div>' : '') +
      (c.facilities_en ? '<div class="qual">' + esc(c.facilities_en) + '</div>' : '') +
      reach +
      (c.note ? '<div class="staff-note"><b>For staff:</b> ' + esc(c.note) + '</div>' : '') +
      '<div class="cl-actions">' +
      (c.map ? '<a class="btn primary" href="' + esc(c.map) + '" target="_blank" rel="noopener">' + ic('map-outline') + 'Open map</a>' : '') +
      c.phones.map(function (p) { return '<a class="btn" href="tel:+91' + esc(String(p).replace(/\D/g, '')) + '">' + ic('call-outline') + esc(phoneFmt(p)) + '</a>'; }).join('') +
      '<button type="button" class="btn" data-copytext="' + esc(copyAddr) + '">Copy address + map</button>' +
      '</div></article>';
  }

  // ---------- search results ----------
  function renderSearch(q) {
    markNav('');
    var res = search(q);
    var qs = res.filter(function (r) { return r.it.kind === 'q'; }).slice(0, 10);
    var ts = res.filter(function (r) { return r.it.kind === 't'; }).slice(0, 8);
    var cs = res.filter(function (r) { return r.it.kind === 'c'; }).slice(0, 6);
    var html = '<h1>Results for “' + esc(q) + '”</h1>';
    if (!res.length) {
      html += '<div class="card empty"><p>Nothing found for “' + esc(q) + '”.</p><p>Try one simple word — for example <b>fee</b>, <b>fasting</b>, <b>HbA1c</b>, <b>Tirur</b> — or pick a section on the left.</p></div>';
      setView(html, false); return;
    }
    var order = [{ k: 'q', list: qs }, { k: 't', list: ts }, { k: 'c', list: cs }];
    // show the strongest group first
    order.sort(function (a, b) { return (b.list[0] ? b.list[0].score : 0) - (a.list[0] ? a.list[0].score : 0); });
    order.forEach(function (g) {
      if (!g.list.length) return;
      if (g.k === 'q') html += '<section class="res-group"><h2>Questions (' + g.list.length + ')</h2><div class="qlist">' + g.list.map(function (r) { return qItem(r.it.ref, q); }).join('') + '</div></section>';
      if (g.k === 't') html += '<section class="res-group"><h2>Lab tests (' + g.list.length + ')' + (S.clinic ? ' — prices for ' + esc(clinicName(S.clinic)) : '') + '</h2>' +
        (S.clinic ? '' : '<div class="notice warn"><p>Pick the caller\'s clinic to see prices: <a href="#/d/labprices">open Lab test prices</a>.</p></div>') +
        '<div class="tests">' + g.list.map(function (r) { return testCard(r.it.ref); }).join('') + '</div></section>';
      if (g.k === 'c') html += '<section class="res-group"><h2>Clinics (' + g.list.length + ')</h2>' + g.list.map(function (r) {
        var c = r.it.ref; return '<a class="card res-link" href="#/d/clinics/' + esc(c.id) + '" data-leave-search><b>' + esc(c.name_en) + '</b> <span class="ml" lang="ml">' + esc(c.name_ml) + '</span><span class="r-sub">' + esc(c.address_en) + '</span></a>';
      }).join('') + '</section>';
    });
    setView(html, false);
    window.scrollTo(0, 0);
  }

  // ---------- events ----------
  function bindGlobal() {
    window.addEventListener('hashchange', route);
    var qIn = $('#q'), qClear = $('#q-clear'), timer;
    qIn.addEventListener('input', function () {
      qClear.hidden = !qIn.value;
      clearTimeout(timer); timer = setTimeout(route, 120);
    });
    qIn.addEventListener('keydown', function (e) { if (e.key === 'Escape') { qIn.value = ''; qClear.hidden = true; route(); } });
    qClear.addEventListener('click', function () { qIn.value = ''; qClear.hidden = true; qIn.focus(); route(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== qIn && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); qIn.focus(); qIn.select(); }
    });
    $$('.lang button').forEach(function (b) {
      b.addEventListener('click', function () { S.lang = b.getAttribute('data-lang'); store('lang', S.lang); applyLang(); rerender(); });
    });
    $('#nav').addEventListener('click', function (e) {
      var a = e.target.closest('a'); if (!a || !$('#q').value) return;
      $('#q').value = ''; $('#q-clear').hidden = true;
      if (location.hash === a.getAttribute('href')) { e.preventDefault(); route(); }
    });
    var ro = function () { document.documentElement.style.setProperty('--top-h', $('.top').offsetHeight + 'px'); };
    window.addEventListener('resize', ro); ro();

    $('#view').addEventListener('click', function (e) {
      var t = e.target.closest('button, a'); if (!t) return;
      if (t.hasAttribute('data-toggle')) {
        var id = t.getAttribute('data-toggle'); S.open[id] = !S.open[id];
        var item = t.closest('.qitem'); var q = findQ(id);
        item.outerHTML = qItem(q, $('#q').value.trim());
        var nb = $('[data-q="' + id + '"] .qbtn'); if (nb) nb.focus({ preventScroll: true });
        return;
      }
      if (t.hasAttribute('data-copy')) {
        var qq = findQ(t.getAttribute('data-copy')); var lang = t.getAttribute('data-lang');
        copyText(plain(lang === 'ml' ? qq.a_ml : qq.a_en)); return;
      }
      if (t.hasAttribute('data-copytext')) { copyText(t.getAttribute('data-copytext')); return; }
      if (t.hasAttribute('data-openall') || t.hasAttribute('data-closeall')) {
        var d = t.getAttribute('data-openall') || t.getAttribute('data-closeall'); var val = t.hasAttribute('data-openall');
        DATA.faq.questions.forEach(function (x) { if ((x.depts || []).indexOf(d) >= 0) S.open[x.id] = val; });
        $$('.qitem').forEach(function (el) { var qx = findQ(el.getAttribute('data-q')); el.outerHTML = qItem(qx, ''); });
        return;
      }
      if (t.hasAttribute('data-clinic')) {
        S.clinic = S.clinic === t.getAttribute('data-clinic') ? '' : t.getAttribute('data-clinic'); store('clinic', S.clinic);
        $$('[data-clinic]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-clinic') === S.clinic)); });
        renderLabResults(); return;
      }
      if (t.hasAttribute('data-group')) {
        S.labGroup = t.getAttribute('data-group');
        $$('[data-group]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-group') === S.labGroup)); });
        renderLabResults(); return;
      }
      if (t.hasAttribute('data-labclear')) { S.labQuery = ''; S.labGroup = ''; var li = $('#labq'); if (li) li.value = ''; $$('[data-group]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-group') === '')); }); renderLabResults(); return; }
      if (t.hasAttribute('data-leave-search') || (t.tagName === 'A' && /^#\//.test(t.getAttribute('href') || '') && $('#q').value)) {
        $('#q').value = ''; $('#q-clear').hidden = true;
        if (location.hash === t.getAttribute('href')) { e.preventDefault(); route(); }
      }
    });
    $('#view').addEventListener('input', function (e) {
      if (e.target.id === 'labq') { S.labQuery = e.target.value; clearTimeout(timer); timer = setTimeout(renderLabResults, 100); }
    });
  }
  function rerender() {
    var y = window.scrollY; route(); window.scrollTo(0, y);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
