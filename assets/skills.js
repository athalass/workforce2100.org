/* Program skills view and occupation view: workforce2100.org
   Data: data/skills/index.json, data/skills/{CIP2}.json, data/occupations/index.json and data/occupations/{SOC2}.json
   (tools/skills/build_skills.py). ?p=<CIP4|level> shows a program; ?o=<SOC>[&from=<CIP4|level>] shows an occupation. */
(function () {
  var V = '20261205d';
  var $ = function (id) { return document.getElementById(id); };
  var q = $('sk-q'), list = $('sk-list'), root = $('sk-root'), tryp = $('sk-try');
  var IX = null, OX = [], LV = {}, CACHE = {}, OCACHE = {}, CUR = null;
  var LEVEL = { Certificate: 'certificate', Associate: 'associate degree', Bachelor: "bachelor's degree", Graduate: 'graduate degree' };
  var TYPES = {
    B: ['Builders', 'The work shifts toward specifying, testing and owning AI-built systems.', 'Add writing precise specifications, testing and reviewing AI-generated work, and taking responsibility for systems once they run.'],
    A: ['Analysts and managers', 'The human core becomes observing the work on site, putting new systems in place with staff, and training people.', 'Add field observation, leading change with staff, and teaching others to work with AI.'],
    H: ['High-consequence professions', 'AI supports the work, but a person stays in charge of decisions with real consequences.', 'Add checking AI recommendations against the case in front of you, documenting decisions, and knowing when to override.'],
    O: ['Other High programs', 'AI can do much of the routine task time, but no single plan fits these fields.', 'The common thread still applies: directing AI, checking what it produces and owning the result.']
  };
  var GROUPS = [
    ['people', 'Stays with people', 'AI takes on less than 30% of the work that uses it. Protect it and give students more practice.', '#2E7D50'],
    ['shared', 'Shared with AI', 'AI takes on 30–60%. Teach doing it with AI, and checking what AI produces.', '#1F5F8B'],
    ['ai', 'AI takes on much of it', 'AI takes on 60% or more. Shift time from doing it by hand to directing AI and checking its work.', '#C9821B']
  ];
  function grp(x) { return x < 0.3 ? 0 : x < 0.6 ? 1 : 2; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function N(x) { return x == null ? '—' : Math.round(x).toLocaleString('en-US'); }
  function P(x) { return x == null ? '—' : Math.round(x * 100) + '%'; }
  function get(u) { return fetch(u + '?v=' + V).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function lvl(x) { return x >= 0.5 ? 'High' : x >= 0.3 ? 'Medium' : 'Lower'; }

  get('data/skills/index.json').then(function (d) {
    IX = d.index; LV = d.levels;
    var ex = ['51.38|Associate', '52.03|Associate', '11.10|Certificate', '51.08|Certificate'].filter(function (k) { return IX.some(function (r) { return r[0] === k; }); });
    tryp.innerHTML = 'Try: ' + ex.map(function (k) { var r = IX.filter(function (x) { return x[0] === k; })[0]; return '<a href="?p=' + encodeURIComponent(k) + '" data-k="' + k + '">' + esc(r[1]) + ' (' + esc(r[2].toLowerCase()) + ')</a>'; }).join(' · ');
    var u = new URLSearchParams(location.search), p = u.get('p'), o = u.get('o');
    if (o) showOcc(o, p || u.get('from')); else if (p) show(p);
  });
  get('data/occupations/index.json').then(function (d) { OX = d; }).catch(function () { OX = []; });
  tryp.addEventListener('click', function (e) { var a = e.target.closest('a[data-k]'); if (!a) return; e.preventDefault(); pick(a.dataset.k); });

  q.addEventListener('input', function () {
    var w = q.value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    if (!w.length || !IX) { list.hidden = true; return; }
    var hits = IX.filter(function (r) { var t = (r[1] + ' ' + r[2] + ' ' + r[0]).toLowerCase(); return w.every(function (x) { return t.indexOf(x) >= 0; }); }).slice(0, 10);
    var ohits = OX.filter(function (r) { var t = (r[1] + ' ' + r[0]).toLowerCase(); return w.every(function (x) { return t.indexOf(x) >= 0; }); }).slice(0, 6);
    list.innerHTML = (hits.length || ohits.length) ? hits.map(function (r) { return '<li><a href="?p=' + encodeURIComponent(r[0]) + '" data-k="' + r[0] + '"><b>' + esc(r[1]) + '</b><span>' + esc(r[2]) + ' · ' + N(r[3]) + ' graduates a year nationally · AI ' + P(r[4]) + '</span></a></li>'; }).join('') +
      ohits.map(function (r) { return '<li><a href="?o=' + encodeURIComponent(r[0]) + '" data-o="' + r[0] + '"><b>' + esc(r[1]) + '</b><span>Occupation · ' + esc(r[0]) + ' · AI ' + P(r[2]) + '</span></a></li>'; }).join('') : '<li class="muted">No program or occupation matches. Try a shorter word.</li>';
    list.hidden = false;
  });
  list.addEventListener('click', function (e) { var a = e.target.closest('a[data-k],a[data-o]'); if (!a) return; e.preventDefault(); if (a.dataset.o) pickOcc(a.dataset.o, null); else pick(a.dataset.k); });
  document.addEventListener('click', function (e) { if (!e.target.closest('.bf-occ')) list.hidden = true; });
  $('sk-form').addEventListener('submit', function (e) { e.preventDefault(); var a = list.querySelector('a[data-k],a[data-o]'); if (!a) return; if (a.dataset.o) pickOcc(a.dataset.o, null); else pick(a.dataset.k); });
  root.addEventListener('click', function (e) {
    if (e.target.closest('#sk-csv')) { e.preventDefault(); csv(); return; }
    var o = e.target.closest('a[data-occ]'); if (o) { e.preventDefault(); pickOcc(o.dataset.occ, o.dataset.from || null); return; }
    var b = e.target.closest('a[data-back]'); if (b) { e.preventDefault(); pick(b.dataset.back); }
  });
  window.addEventListener('popstate', function () { var u = new URLSearchParams(location.search), p = u.get('p'), o = u.get('o'); if (o) showOcc(o, p || u.get('from')); else if (p) show(p); });

  function pick(k) { list.hidden = true; q.value = ''; history.pushState(null, '', location.pathname + '?p=' + encodeURIComponent(k)); show(k); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function pickOcc(o, from) { list.hidden = true; q.value = ''; history.pushState(null, '', location.pathname + '?o=' + encodeURIComponent(o) + (from ? '&from=' + encodeURIComponent(from) : '')); showOcc(o, from); window.scrollTo({ top: 0, behavior: 'smooth' }); }

  function showOcc(o, from) {
    var c2 = o.slice(0, 2);
    (OCACHE[c2] ? Promise.resolve(OCACHE[c2]) : get('data/occupations/' + c2 + '.json').then(function (d) { OCACHE[c2] = d; return d; })).then(function (d) {
      var r = d[o];
      if (!r) { root.innerHTML = '<div class="wrap bf-empty">We do not have a view for this occupation.</div>'; return; }
      CUR = null; renderOcc(o, r, from);
    }).catch(function () { root.innerHTML = '<div class="wrap bf-empty">Sorry, the data could not be loaded.</div>'; });
  }

  // "How these fit together": the chain from tasks to work activities to skills
  function fit(where, intro) {
    var step = function (n, t, sub, txt, here) { return '<div class="fit-step"><div class="fit-num">' + n + '</div><div><div class="fit-t">' + t + '</div><div class="fit-sub">' + sub + '</div><p>' + txt + '</p><div class="fit-here">' + here + '</div></div></div>'; };
    var arrow = function (lab) { return '<div class="fit-arrow" aria-hidden="true"><span>→</span><small>' + lab + '</small></div>'; };
    return '<section class="bf-sec"><div class="wrap"><div class="fit"><h2>How these fit together</h2><p class="lead">' + intro + '</p><div class="fit-row">' +
      step(1, 'Tasks', 'About 18,000 O*NET tasks, each specific to one occupation', 'Each task is tested: can AI do it, and does it cost less than a person once errors, checking and the stakes are counted?', where[0]) +
      arrow('O*NET links each task to work activities') +
      step(2, 'Work activities', '~2,000 detailed → ~330 intermediate → 41 general', 'Tasks are grouped into O*NET\'s 41 general work activities. Each activity\'s time and AI share add up from its tasks.', where[1]) +
      arrow('O*NET links each skill to work activities') +
      step(3, 'Skills', 'O*NET 31 essential and transferable skills', 'Each skill takes its share from the activities it is used in. It describes the work the skill is used for, not the skill itself.', where[2]) +
      '</div></div></div></section>';
  }

  function actsTable(acts) {
    return '<div class="sk-legend">' + GROUPS.map(function (g) { return '<span><i style="background:' + g[3] + '"></i><b>' + g[1] + '.</b> ' + g[2] + '</span>'; }).join('') + '</div>' +
      '<div class="tscroll"><table class="pf-table sk-table"><thead><tr><th>Work activity</th><th>Share of task time</th><th>Share AI can take on</th><th>What it means</th></tr></thead><tbody>' +
      acts.map(function (a) { var g = GROUPS[grp(a[2])]; return '<tr><td><b>' + esc(a[0]) + '</b></td><td class="sk-num">' + bar(a[3], acts[0][3], '#9DB3C6') + P(a[3]) + '</td><td class="sk-num">' + bar(a[2], 1, g[3]) + P(a[2]) + '</td><td><span class="sk-tag" style="color:' + g[3] + ';border-color:' + g[3] + '">' + g[1] + '</span></td></tr>'; }).join('') +
      '</tbody></table></div>';
  }
  function skillsTable(sk) {
    return '<div class="tscroll"><table class="pf-table sk-table"><thead><tr><th>Skill</th><th>Importance</th><th>Share of related work AI can take on</th></tr></thead><tbody>' +
      sk.map(function (s) { var g = GROUPS[grp(s[2])]; return '<tr><td><b>' + esc(s[0]) + '</b></td><td class="sk-num">' + bar(s[1], 5, '#5D88AC') + s[1].toFixed(1) + '</td><td class="sk-num">' + bar(s[2], 1, g[3]) + P(s[2]) + '</td></tr>'; }).join('') +
      '</tbody></table></div>';
  }
  // task classes from the model: e = exposure weight (0, 0.75 for E2, 1 for E1), pay = AI is cheaper than the worker
  var TCLS = [
    ['AI can take on', 'AI can do the task, and it costs less than a person even after checking and errors.', '#C9821B'],
    ['AI can take on most of it', 'AI can do about three quarters of the task with added tools; the rest stays with the person.', '#9A5F0E'],
    ['AI helps; the person leads', 'AI can help, but the cost test does not favor handing it over.', '#1F5F8B'],
    ['Stays with people', 'Current AI cannot do this task.', '#2E7D50']
  ];
  function tcls(t) { return t[2] === 0 ? 3 : !t[3] ? 2 : t[2] < 1 ? 1 : 0; }

  function renderOcc(o, r, from) {
    var fromT = null;
    if (from && IX) { var hit = IX.filter(function (x) { return x[0] === from; })[0]; if (hit) fromT = hit[1] + ' (' + hit[2].toLowerCase() + ')'; }
    document.title = r.t + ': tasks, work activities and skills — Workforce 2100';
    $('sk-eyebrow').textContent = 'Explore the data · Occupation view';
    $('sk-h1').textContent = r.t;
    $('sk-lede').innerHTML = 'Occupation ' + esc(o) + ' · ' + r.tasks.length + ' O*NET tasks. Which tasks AI is likely to take on, the work activities they make up and the skills behind them, according to our model and today\'s data.' +
      (from ? ' <a href="?p=' + encodeURIComponent(from) + '" data-back="' + esc(from) + '">← Back to ' + esc(fromT || 'the program') + '</a>' : '');
    var sk = r.skills.filter(function (s) { return s[1] >= 3; }); if (sk.length < 8) sk = r.skills.slice(0, 10);
    var cnt = [0, 0, 0, 0], tim = [0, 0, 0, 0]; r.tasks.forEach(function (t) { var c = tcls(t); cnt[c]++; tim[c] += t[1]; });
    var h = '<section class="bf-sec"><div class="wrap"><div class="bf-kpis sk-k3 sk-k4">' +
      '<div class="bf-kpi"><b>' + P(r.ai) + '</b><span>of the task time in this occupation AI can take on</span></div>' +
      '<div class="bf-kpi"><b style="color:#2E7D50">' + P(r.core) + '</b><span>of the task time stays with people</span></div>' +
      '</div></div></section>';
    h += fit(['“All tasks” below', '“Work activities” table', '“Skills” table'], 'The AI estimate is made task by task. Work activities and skills are built from this occupation\'s tasks, using O*NET\'s own links.');
    h += '<section class="bf-sec bf-tint"><div class="wrap"><h2>All tasks</h2><p class="lead-in">Step 1: every O*NET task for this occupation, with its share of the work time (core tasks count twice as much as supplemental ones) and what AI can do with it.</p>' +
      '<div class="sk-legend sk-legend4">' + TCLS.map(function (c, i) { return '<span><i style="background:' + c[2] + '"></i><b>' + c[0] + '</b> (' + cnt[i] + ' tasks, ' + P(tim[i]) + ' of time). ' + c[1] + '</span>'; }).join('') + '</div>' +
      '<div class="tscroll"><table class="pf-table sk-table sk-ttable"><thead><tr><th>Task</th><th>Share of time</th><th>What AI can do</th></tr></thead><tbody>' +
      r.tasks.map(function (t) { var c = TCLS[tcls(t)]; return '<tr><td>' + esc(t[0] || '(task text not available)') + (t[4] === 'S' ? ' <span class="muted">· supplemental</span>' : '') + '</td><td class="sk-num">' + bar(t[1], r.tasks[0][1], '#9DB3C6') + P(t[1]) + '</td><td><span class="sk-tag" style="color:' + c[2] + ';border-color:' + c[2] + '">' + c[0] + '</span></td></tr>'; }).join('') +
      '</tbody></table></div></div></section>';
    h += '<section class="bf-sec"><div class="wrap"><h2>Work activities</h2><p class="lead-in">Step 2: the tasks above, grouped into O*NET\'s general work activities.</p>' + actsTable(r.acts.filter(function (a) { return a[3] >= 0.01; })) + '</div></section>';
    h += '<section class="bf-sec bf-tint"><div class="wrap"><h2>Skills</h2><p class="lead-in">Step 3: each skill takes its share from the work activities it is used in.</p>' +
      '<p class="intro">The skills this occupation rates as important (O*NET, 3 or higher on a 1–5 scale). Read the share as a guide, not a verdict: judgment, for example, still decides whether AI\'s work is right.</p>' + skillsTable(sk) +
      (from ? '<p class="bf-dl"><a class="pf-btn" href="?p=' + encodeURIComponent(from) + '" data-back="' + esc(from) + '">← Back to ' + esc(fromT || 'the program') + '</a></p>' : '') + '</div></section>';
    root.innerHTML = h;
  }

  function show(k) {
    var c2 = k.slice(0, 2);
    (CACHE[c2] ? Promise.resolve(CACHE[c2]) : get('data/skills/' + c2 + '.json').then(function (d) { CACHE[c2] = d; return d; })).then(function (d) {
      var r = d[k];
      if (!r) { root.innerHTML = '<div class="wrap bf-empty">We do not have a skills view for this program. Try searching for a related program.</div>'; return; }
      r.key = k; CUR = r; render(r);
    }).catch(function () { root.innerHTML = '<div class="wrap bf-empty">Sorry, the data could not be loaded.</div>'; });
  }

  function bar(v, max, col) { return '<span class="sk-bar"><i style="width:' + Math.max(2, Math.min(100, v / max * 100)).toFixed(0) + '%;background:' + col + '"></i></span>'; }

  function render(r) {
    document.title = r.t + ' (' + r.lv + '): skills view — Workforce 2100';
    $('sk-eyebrow').textContent = 'Explore the data · Program skills view';
    $('sk-h1').textContent = r.t;
    $('sk-lede').innerHTML = esc(r.lv) + ' programs nationally · ' + N(r.n) + ' graduates a year (IPEDS 2023–24). Which skills behind this program AI is likely to take on by 2035, which stay with people, and what to change, according to our model and today\'s data.';
    var sk = r.skills.filter(function (s) { return s[1] >= 3; });
    if (sk.length < 8) sk = r.skills.slice(0, 10);
    var tm = [0, 0, 0], tt = 0; r.acts.forEach(function (a) { tm[grp(a[2])] += a[3]; tt += a[3]; });
    var L = lvl(r.ai);
    var acts = r.acts.filter(function (a) { return a[3] >= 0.02; }).slice(0, 14);
    var h = '<section class="bf-sec"><div class="wrap">' +
      '<div class="sk-top"><div class="bf-kpis sk-k3">' +
      '<div class="bf-kpi"><b>' + P(r.ai) + '</b><span>of graduates\' task-hours AI can take on · <span class="cl cl-' + L.toLowerCase() + '">' + L + ' curriculum change</span></span><small>' + esc(r.lv) + ' programs on average: ' + P(LV[r.lv]) + '</small></div>' +
      GROUPS.map(function (g, i) { return '<div class="bf-kpi"><b style="color:' + g[3] + '">' + P(tt ? tm[i] / tt : 0) + '</b><span>of graduates\' time is in work that ' + ['stays with people', 'is shared with AI', 'AI takes on for the most part'][i] + '</span></div>'; }).join('') +
      '</div>' +
      '<div class="sk-occ"><h3>Where graduates work</h3><ul>' + r.occ.map(function (o) { return '<li><span>' + (o[2] ? '<a href="?o=' + encodeURIComponent(o[2]) + '&from=' + encodeURIComponent(r.key) + '" data-occ="' + o[2] + '" data-from="' + esc(r.key) + '">' + esc(o[0]) + '</a>' : esc(o[0])) + '</span><b>' + P(o[1]) + '</b></li>'; }).join('') + '</ul>' + (r.occ[0] && r.occ[0][2] ? '<p class="sk-occ-note">Click a job to see all its tasks, work activities and skills.</p>' : '') + '</div></div>' +
      (r.type ? '<p class="bf-tip"><b>' + TYPES[r.type][0] + '.</b> ' + TYPES[r.type][1] + ' ' + TYPES[r.type][2] + '</p>' : '') +
      '</div></section>';

    h += fit(['“Tasks graduates do” section', '“What graduates do” table', '“The skills behind this program” table'], 'The AI estimate is made task by task. Work activities and skills are built from the tasks, using O*NET\'s own links, and then weighted by the jobs this program\'s graduates go into.');
    h += '<section class="bf-sec bf-tint" id="sk-tasksec"><div class="wrap"><h2>Tasks graduates do, and what AI can do with each</h2>' +
      '<p class="lead-in">Step 1: every O*NET task in the main jobs graduates go into, weighted by graduates\' time.</p>' +
      '<div id="sk-tasklist"><p class="muted">Loading the tasks…</p></div></div></section>';
    h += '<section class="bf-sec"><div class="wrap"><h2>What graduates do, and what AI can take on</h2><p class="lead-in">Step 2: the tasks, grouped into O*NET\'s 41 work activities.</p>' +
      '<p class="intro">The work activities that take the most of graduates\' task time (O*NET), with the share of each that AI can take on.</p>' +
      '<div class="sk-legend">' + GROUPS.map(function (g) { return '<span><i style="background:' + g[3] + '"></i><b>' + g[1] + '.</b> ' + g[2] + '</span>'; }).join('') + '</div>' +
      '<div class="tscroll"><table class="pf-table sk-table"><thead><tr><th>Work activity</th><th>Share of task time</th><th>Share AI can take on</th><th>What it means</th></tr></thead><tbody>' +
      acts.map(function (a) { var g = GROUPS[grp(a[2])]; return '<tr><td><b>' + esc(a[0]) + '</b></td><td class="sk-num">' + bar(a[3], acts[0][3], '#9DB3C6') + P(a[3]) + '</td><td class="sk-num">' + bar(a[2], 1, g[3]) + P(a[2]) + '</td><td><span class="sk-tag" style="color:' + g[3] + ';border-color:' + g[3] + '">' + g[1] + '</span></td></tr>'; }).join('') +
      '</tbody></table></div></div></section>';

    h += '<section class="bf-sec bf-tint"><div class="wrap"><h2>The skills behind this program</h2><p class="lead-in">Step 3: each skill takes its share from the work activities it is used in.</p>' +
      '<p class="intro">The skills the program\'s jobs rate as important (O*NET, 3 or higher on a 1–5 scale). The second column is the share of the work activities linked to each skill that AI can take on. Skills are used across many activities, so read it as a guide, not a verdict: judgment, for example, still decides whether AI\'s work is right.</p>' +
      '<div class="tscroll"><table class="pf-table sk-table"><thead><tr><th>Skill</th><th>Importance</th><th>Share of related work AI can take on</th></tr></thead><tbody>' +
      sk.map(function (s) { var g = GROUPS[grp(s[2])]; return '<tr><td><b>' + esc(s[0]) + '</b></td><td class="sk-num">' + bar(s[1], 5, '#5D88AC') + s[1].toFixed(1) + '</td><td class="sk-num">' + bar(s[2], 1, g[3]) + P(s[2]) + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '</div></section>';

    h += '<section class="bf-sec"><div class="wrap"><h2>A curriculum review in four steps</h2><ol class="sk-steps">' +
      '<li><b>Protect.</b> Map where the program teaches the skills that stay with people, and add practice with real stakes: clinicals, labs, field work, client projects.</li>' +
      '<li><b>Teach checking.</b> For the shared skills, have students do the work with AI and grade how well they check and correct its output, not only the final product.</li>' +
      '<li><b>Rebalance.</b> Where AI takes on most of the work, cut drill on doing it by hand and teach students to set up the task, direct AI and verify the result.</li>' +
      '<li><b>Ask employers.</b> Bring this list to the advisory board: which tasks are already shifting to AI locally, and what new hires are expected to check and own.</li>' +
      '</ol><p class="bf-dl"><a class="pf-btn" href="#" id="sk-csv">Download the tasks, skills and activities (CSV) for a review worksheet</a></p></div></section>';
    root.innerHTML = h;
    progTasks(r);
  }

  // Program task list: every task of the program's main jobs (occupation files), time weighted by graduate share
  var TF = { c: -1, o: '', all: false };
  function loadOcc(o) {
    var c2 = o.slice(0, 2);
    return (OCACHE[c2] ? Promise.resolve(OCACHE[c2]) : get('data/occupations/' + c2 + '.json').then(function (d) { OCACHE[c2] = d; return d; })).then(function (d) { return d[o]; });
  }
  function progTasks(r) {
    var occ = r.occ.filter(function (o) { return o[2]; });
    var box = $('sk-tasklist'); if (!box) return;
    if (!occ.length) { box.innerHTML = '<p class="muted">Task detail is not available for these jobs.</p>'; return; }
    Promise.all(occ.map(function (o) { return loadOcc(o[2]); })).then(function (ds) {
      if (CUR !== r) return;
      var rows = [], cov = 0;
      ds.forEach(function (d, i) { if (!d) return; var o = occ[i]; cov += o[1]; d.tasks.forEach(function (t) { rows.push({ t: t[0], j: o[0], soc: o[2], w: t[1] * o[1], c: tcls(t), s: t[4] }); }); });
      var tot = rows.reduce(function (a, x) { return a + x.w; }, 0);
      rows.forEach(function (x) { x.w = x.w / tot; });
      rows.sort(function (a, b) { return b.w - a.w; });
      r._tasks = rows; r._cov = cov; TF = { c: -1, o: '', all: false };
      drawTasks(r);
    }).catch(function () { box.innerHTML = '<p class="muted">Sorry, the tasks could not be loaded.</p>'; });
  }
  function drawTasks(r) {
    var box = $('sk-tasklist'), rows = r._tasks; if (!box || !rows) return;
    var jobs = []; rows.forEach(function (x) { if (jobs.indexOf(x.j) < 0) jobs.push(x.j); });
    var inJob = rows.filter(function (x) { return !TF.o || x.j === TF.o; }), jt = inJob.reduce(function (a, x) { return a + x.w; }, 0) || 1;
    var cnt = [0, 0, 0, 0], tim = [0, 0, 0, 0]; inJob.forEach(function (x) { cnt[x.c]++; tim[x.c] += x.w / jt; });
    var Ps = function (x) { return x > 0 && x < 0.005 ? '<1%' : P(x); };
    var sel = rows.filter(function (x) { return (TF.c < 0 || x.c === TF.c) && (!TF.o || x.j === TF.o); });
    var shown = TF.all ? sel : sel.slice(0, 25), mx = sel.length ? sel[0].w : 1;
    box.innerHTML = '<p class="intro">' + rows.length + ' tasks from ' + (jobs.length === 1 ? 'the main job, which takes ' : 'the ' + jobs.length + ' main jobs, which take ') + P(r._cov) + ' of graduates. Each task\'s share is its share of the job\'s work time (core tasks count twice as much as supplemental ones) times the share of graduates in that job.</p>' +
      '<div class="sk-tfilter" role="group" aria-label="Filter tasks by what AI can do">' +
      '<button type="button" data-c="-1" class="' + (TF.c < 0 ? 'on' : '') + '">All tasks <span>' + inJob.length + '</span></button>' +
      TCLS.map(function (c, i) { return '<button type="button" data-c="' + i + '" class="' + (TF.c === i ? 'on' : '') + '" style="--c:' + c[2] + '"' + (cnt[i] ? '' : ' disabled') + '><i></i>' + c[0] + ' <span>' + cnt[i] + ' tasks · ' + Ps(tim[i]) + ' of time' + (TF.o ? ' in this job' : '') + '</span></button>'; }).join('') +
      '</div>' +
      '<label class="sk-tjob">Job <select id="sk-tjob"><option value="">All jobs</option>' + jobs.map(function (j) { return '<option' + (TF.o === j ? ' selected' : '') + '>' + esc(j) + '</option>'; }).join('') + '</select></label>' +
      '<p class="sk-tnote">' + (TF.c >= 0 ? esc(TCLS[TF.c][1]) : TCLS.map(function (c) { return '<b>' + c[0] + ':</b> ' + esc(c[1]); }).join(' ')) + '</p>' +
      '<div class="tscroll"><table class="pf-table sk-table sk-ttable"><thead><tr><th>Task</th><th>Job</th><th>Share of graduates\' time</th><th>What AI can do</th></tr></thead><tbody>' +
      shown.map(function (x) { var c = TCLS[x.c]; return '<tr><td>' + esc(x.t || '(task text not available)') + (x.s === 'S' ? ' <span class="muted">· supplemental</span>' : '') + '</td><td class="sk-tj"><a href="?o=' + encodeURIComponent(x.soc) + '&from=' + encodeURIComponent(r.key) + '" data-occ="' + x.soc + '" data-from="' + esc(r.key) + '">' + esc(x.j) + '</a></td><td class="sk-num">' + bar(x.w, mx, '#9DB3C6') + (x.w >= 0.001 ? (x.w * 100).toFixed(1) + '%' : '<0.1%') + '</td><td><span class="sk-tag" style="color:' + c[2] + ';border-color:' + c[2] + '">' + c[0] + '</span></td></tr>'; }).join('') +
      (sel.length ? '' : '<tr><td colspan="4" class="muted">No tasks in this group.</td></tr>') +
      '</tbody></table></div>' +
      (sel.length > shown.length ? '<p class="bf-dl"><button type="button" class="pf-btn" id="sk-tall">Show all ' + sel.length + ' tasks</button></p>' : '');
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('.sk-tfilter button'); if (b && CUR) { TF.c = +b.dataset.c; TF.all = false; drawTasks(CUR); return; }
    if (e.target.closest('#sk-tall') && CUR) { TF.all = true; drawTasks(CUR); }
  });
  root.addEventListener('change', function (e) { if (e.target.id === 'sk-tjob' && CUR) { TF.o = e.target.value; TF.all = false; drawTasks(CUR); } });

  function csv() {
    if (!CUR) return;
    var rows = [['program', 'level', 'kind', 'name', 'importance_1_to_5', 'share_of_task_time', 'share_ai_can_take_on', 'group']];
    CUR.skills.forEach(function (s) { rows.push([CUR.t, CUR.lv, 'skill', s[0], s[1], '', s[2], GROUPS[grp(s[2])][1]]); });
    CUR.acts.forEach(function (a) { rows.push([CUR.t, CUR.lv, 'work activity', a[0], a[1] == null ? '' : a[1], a[3], a[2], GROUPS[grp(a[2])][1]]); });
    (CUR._tasks || []).forEach(function (x) { rows.push([CUR.t, CUR.lv, 'task (' + x.j + ')', x.t, '', x.w.toFixed(4), '', TCLS[x.c][0]]); });
    var s = rows.map(function (r) { return r.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv' }));
    a.download = (CUR.t.replace(/[^A-Za-z0-9]+/g, '_') + '_' + CUR.lv + '_skills.csv'); a.click();
  }
})();
