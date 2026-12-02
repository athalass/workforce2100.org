/**
 * workforce2100.org: study interest list, correction requests, contact messages and newsletter sign-ups.
 *
 * One script, four separate Google Sheets:
 *   1. "Work 2035 Tracking Study: interest list" (private; used only for the study)
 *   2. "College profiles: correction requests"     (working list behind the public corrections log)
 *   3. "workforce2100.org: contact messages"       (messages from the contact form; each one is also emailed to you)
 *   4. "workforce2100.org: newsletter"             (sign-ups from the footer box and the contact form checkbox;
 *                                                    no email to you; a repeat sign-up does not add a second row)
 *
 * ADDING THE NEWSLETTER TO AN EXISTING DEPLOYMENT (Dec 2026)
 *   Paste this whole file over the old code, Save, choose "setup" in the function menu and click Run (it creates
 *   only the new newsletter Sheet; the other three are kept), then Deploy > Manage deployments > Edit (pencil)
 *   > Version: New version > Deploy. The web app URL stays the same.
 *
 * SETUP (once, about 5 minutes)
 *   1. Go to https://script.google.com while signed in as athalass@gmail.com and click "New project".
 *   2. Delete the sample code, paste this whole file, and click Save. Name the project
 *      "workforce2100.org forms".
 *   3. In the function menu at the top, choose "setup" and click Run. Approve access when Google asks
 *      (it needs to create the two Sheets and email you when something arrives).
 *      The log at the bottom shows the links to the two new Sheets; they are also in your Drive.
 *   4. Click Deploy > New deployment > type "Web app".
 *        Execute as: Me
 *        Who has access: Anyone
 *      Click Deploy and copy the Web app URL (it ends in /exec). Send that URL to Claude.
 *
 * If you change this code later: Deploy > Manage deployments > Edit (pencil) > Version: New version
 * > Deploy. The URL stays the same.
 */

var NOTIFY = true;                 // email you when a form arrives
var MIN_SECONDS = 3;               // submissions faster than this are treated as bots

var SHEETS = {
  interest: {
    title: 'Work 2035 Tracking Study: interest list',
    tab: 'interest',
    columns: ['received_at', 'name', 'title', 'role', 'institution', 'state', 'email', 'note',
              'consent_to_contact', 'source_page', 'status', 'notes_internal']
  },
  contact: {
    title: 'workforce2100.org: contact messages',
    tab: 'messages',
    columns: ['received_at', 'name', 'email', 'organization', 'topic', 'message', 'page', 'status', 'notes_internal']
  },
  correction: {
    title: 'College profiles: correction requests',
    tab: 'requests',
    columns: ['received_at', 'ref', 'institution', 'state', 'section', 'what_looks_wrong',
              'what_it_should_be_and_source', 'reply_email', 'ok_to_list_in_public_log', 'page',
              'status', 'reply_sent_on', 'fixed_in', 'public_log_text']
  },
  newsletter: {
    title: 'workforce2100.org: newsletter',
    tab: 'subscribers',
    columns: ['received_at', 'email', 'name', 'signed_up_from', 'page', 'status', 'notes_internal']
  }
};

var ROLES = ['President or chancellor', 'Provost or chief academic officer', 'Other senior leader',
             'Institutional research or planning', 'Association or system office', 'Researcher', 'Other'];
var TOPICS = ['A question about the research', 'Using the data or instruments', 'Collaboration',
              'Media request', 'Speaking invitation', 'A custom analysis for my institution', 'Other'];
var MAX_CONTACT_EMAILS_PER_HOUR = 20;  // protects your daily email quota from spam bursts
var SECTIONS = ['Labor market', 'Local industries', 'Program map', 'Stress test', 'Competition',
                'Adult learners', 'Institution details', 'Other'];

/** Run once from the editor to create both Sheets. Safe to run again. */
function setup() {
  Object.keys(SHEETS).forEach(function (k) {
    var sh = sheet_(k);
    Logger.log(SHEETS[k].title + ': ' + sh.getParent().getUrl());
  });
}

function doGet() {
  return ContentService.createTextOutput('The workforce2100.org forms collector is running.');
}

function doPost(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.website) return json_({ ok: true });                       // spam trap filled in: drop quietly
    var t0 = Number(p.t0 || 0);
    if (t0 && (Date.now() - t0) / 1000 < MIN_SECONDS) return json_({ ok: true });
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (p.form === 'interest') return json_(saveInterest_(p));
      if (p.form === 'correction') return json_(saveCorrection_(p));
      if (p.form === 'contact') return json_(saveContact_(p));
      if (p.form === 'newsletter') return json_(saveNewsletter_(p));
      throw new Error('unknown form');
    } finally { lock.releaseLock(); }
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function saveInterest_(p) {
  var name = clean_(p.name, 120), email = clean_(p.email, 160), inst = clean_(p.institution, 200);
  if (!name || !inst || !validEmail_(email)) throw new Error('missing name, institution or email');
  if (p.consent !== 'yes') throw new Error('no consent');
  var row = [new Date(), name, clean_(p.title, 120), pick_(p.role, ROLES), inst, clean_(p.state, 40), email,
             clean_(p.note, 1500), 'yes', clean_(p.page, 300), 'new', ''];
  sheet_('interest').appendRow(row);
  notify_('Tracking Study: new interest from ' + inst,
          name + (p.title ? ', ' + p.title : '') + '\n' + inst + (p.state ? ' (' + p.state + ')' : '') + '\n' + email +
          (p.note ? '\n\n' + p.note : ''));
  return { ok: true };
}

function saveContact_(p) {
  var name = clean_(p.name, 120), email = clean_(p.email, 160), msg = clean_(p.message, 5000);
  if (!name || !msg || !validEmail_(email)) throw new Error('missing name, email or message');
  var org = clean_(p.org, 200), topic = pick_(p.topic, TOPICS);
  sheet_('contact').appendRow([new Date(), name, email, org, topic, msg, clean_(p.page, 300), 'new', '']);
  if (p.newsletter === 'yes') addSubscriber_(email, name, 'contact form', p.page);
  var cache = CacheService.getScriptCache(), n = Number(cache.get('contact_mails') || 0);
  if (NOTIFY && n < MAX_CONTACT_EMAILS_PER_HOUR) {
    cache.put('contact_mails', String(n + 1), 3600);
    try {
      MailApp.sendEmail({
        to: Session.getEffectiveUser().getEmail(),
        replyTo: email.replace(/^'/, ''),
        name: 'workforce2100.org contact form',
        subject: '[workforce2100.org] ' + (topic || 'Message') + ' from ' + name + (org ? ', ' + org : ''),
        body: msg + '\n\n--\n' + name + (org ? '\n' + org : '') + '\n' + email +
              '\nTopic: ' + (topic || '(none)') + '\nSent from: ' + (p.page || 'workforce2100.org') +
              '\n\nReply to this email to answer ' + name + ' directly.'
      });
    } catch (e) {}
  }
  return { ok: true };
}

function saveNewsletter_(p) {
  var email = clean_(p.email, 160);
  if (!validEmail_(email)) throw new Error('bad email');
  addSubscriber_(email, clean_(p.name, 120), 'footer', p.page);
  return { ok: true };
}

/** Adds one subscriber; an address already on the list (any status) is not added again. */
function addSubscriber_(email, name, from, page) {
  var sh = sheet_('newsletter'), key = String(email).replace(/^'/, '').toLowerCase(), n = sh.getLastRow();
  if (n > 1) {
    var have = sh.getRange(2, 2, n - 1, 1).getValues();
    for (var i = 0; i < have.length; i++) {
      if (String(have[i][0]).replace(/^'/, '').toLowerCase() === key) return;
    }
  }
  sh.appendRow([new Date(), email, name || '', from, clean_(page, 300), 'subscribed', '']);
}

function saveCorrection_(p) {
  var inst = clean_(p.institution, 200), wrong = clean_(p.wrong, 3000);
  if (!inst || !wrong) throw new Error('missing institution or description');
  var email = clean_(p.email, 160);
  if (email && !validEmail_(email)) throw new Error('bad email');
  var sh = sheet_('correction');
  var ref = 'C-' + Utilities.formatDate(new Date(), 'America/New_York', 'yyyyMMdd') + '-' + (sh.getLastRow());
  var row = [new Date(), ref, inst, clean_(p.state, 40), pick_(p.section, SECTIONS), wrong,
             clean_(p.should, 3000), email, p.listok === 'no' ? 'no' : 'yes', clean_(p.page, 400),
             'new', '', '', ''];
  sh.appendRow(row);
  notify_('Correction request ' + ref + ': ' + inst,
          'Section: ' + (p.section || '') + '\n\nWhat looks wrong:\n' + wrong +
          (p.should ? '\n\nWhat it should be / source:\n' + p.should : '') +
          '\n\nReply to: ' + (email || '(no email given)') + '\nOK to list publicly: ' + (p.listok === 'no' ? 'no' : 'yes') +
          '\nPage: ' + (p.page || ''));
  return { ok: true, ref: ref };
}

// ---------- helpers ----------
function sheet_(key) {
  var cfg = SHEETS[key], props = PropertiesService.getScriptProperties();
  var id = props.getProperty('sheet_' + key), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create(cfg.title); props.setProperty('sheet_' + key, ss.getId()); }
  var sh = ss.getSheetByName(cfg.tab);
  if (!sh) {
    sh = ss.getSheets()[0];
    sh.setName(cfg.tab);
  }
  if (sh.getLastRow() === 0) {
    sh.appendRow(cfg.columns);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cfg.columns.length).setFontWeight('bold');
  }
  return sh;
}
function clean_(v, max) {
  v = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (/^[=+\-@]/.test(v)) v = "'" + v;                               // stop spreadsheet formulas
  return v.slice(0, max);
}
function pick_(v, list) { v = String(v || ''); return list.indexOf(v) >= 0 ? v : ''; }
function validEmail_(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || ''); }
function notify_(subject, body) {
  if (!NOTIFY) return;
  try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[workforce2100.org] ' + subject, body); } catch (e) {}
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
