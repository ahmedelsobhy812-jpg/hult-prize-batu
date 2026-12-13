/**
 * Hult Prize BATU — registration sheet endpoint.
 * Script Properties required: HMAC_SECRET (same value as SHEETS_HMAC_SECRET on Vercel).
 * Deploy: Deploy > New deployment > Web app, execute as "Me", access "Anyone".
 */

var SHEET_NAME = 'Registrations';
var MAX_SKEW_MS = 5 * 60 * 1000;

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('HMAC_SECRET');
    if (!secret) return out_({ ok: false, error: 'secret_missing' });
    if (Math.abs(Date.now() - Number(req.ts)) > MAX_SKEW_MS) return out_({ ok: false, error: 'stale_request' });
    if (!safeEqual_(hmac_(secret, req.ts + '.' + req.payload), String(req.sig))) return out_({ ok: false, error: 'bad_signature' });

    var p = JSON.parse(req.payload);
    var sheet = sheet_(p.headers);
    switch (p.action) {
      case 'ping': return out_({ ok: true, rows: Math.max(sheet.getLastRow() - 1, 0) });
      case 'append': return out_(append_(sheet, p, secret));
      case 'list': return out_({ ok: true, records: list_(sheet) });
      case 'get': return out_(get_(sheet, p.id));
      case 'update': return out_(update_(sheet, p));
      case 'delete': return out_(remove_(sheet, p.id));
      default: return out_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() {
  return out_({ ok: false, error: 'use_post' });
}

function setup() {
  var secret = PropertiesService.getScriptProperties().getProperty('HMAC_SECRET');
  if (!secret) throw new Error('Add HMAC_SECRET in Project Settings > Script properties first.');
  sheet_(null);
}

function sheet_(headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (headers && headers.length) {
    var current = sh.getLastColumn() > 0 ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : [];
    var missing = headers.filter(function (h) { return current.indexOf(h) === -1; });
    if (current.length === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sh.setFrozenRows(1);
    } else if (missing.length) {
      sh.getRange(1, current.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
    }
  }
  return sh;
}

function header_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
}

function findRow_(sh, col, value) {
  var last = sh.getLastRow();
  if (last < 2) return -1;
  var hit = sh.getRange(2, col, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : -1;
}

function append_(sh, p, secret) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var h = header_(sh);
    var keyCol = h.indexOf('Request ID') + 1;
    var idCol = h.indexOf('Registration ID') + 1;
    if (!p.requestId || !p.meta || !p.fields) return { ok: false, error: 'invalid_request' };

    var existing = findRow_(sh, keyCol, p.requestId);
    if (existing > 0) {
      var existingId = sh.getRange(existing, idCol).getValue();
      return { ok: true, duplicate: true, registrationId: existingId, row: existing, receipt: hmac_(secret, p.requestId + ':' + existingId) };
    }

    var props = PropertiesService.getScriptProperties();
    var seq = Number(props.getProperty('SEQ') || '0') + 1;
    props.setProperty('SEQ', String(seq));
    var id = 'HPB-' + ('00000' + seq).slice(-5);

    var values = {};
    Object.keys(p.fields).forEach(function (k) { values[k] = p.fields[k]; });
    values['Registration ID'] = id;
    values['Request ID'] = p.requestId;
    values['Submitted At'] = Utilities.formatDate(new Date(), 'Africa/Cairo', "yyyy-MM-dd HH:mm:ss");
    values['Created By User ID'] = p.meta.userId;
    values['Created By Name'] = p.meta.name;
    values['Created By Role'] = p.meta.role;
    values['Registration Status'] = 'Submitted';

    var row = h.map(function (col) { return values[col] == null ? '' : String(values[col]); });
    var rowNum = sh.getLastRow() + 1;
    var target = sh.getRange(rowNum, 1, 1, h.length);
    target.setNumberFormat('@');
    target.setValues([row]);
    SpreadsheetApp.flush();
    return { ok: true, duplicate: false, registrationId: id, row: rowNum, receipt: hmac_(secret, p.requestId + ':' + id) };
  } finally {
    lock.releaseLock();
  }
}

function list_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var h = header_(sh);
  var data = sh.getRange(2, 1, last - 1, h.length).getDisplayValues();
  return data.map(function (r, i) {
    var o = { _row: String(i + 2) };
    h.forEach(function (col, j) { o[col] = r[j]; });
    return o;
  }).filter(function (o) { return o['Registration ID']; });
}

function get_(sh, id) {
  var h = header_(sh);
  var r = findRow_(sh, h.indexOf('Registration ID') + 1, id);
  if (r < 0) return { ok: false, error: 'not_found' };
  var vals = sh.getRange(r, 1, 1, h.length).getDisplayValues()[0];
  var o = { _row: String(r) };
  h.forEach(function (col, j) { o[col] = vals[j]; });
  return { ok: true, record: o };
}

var LOCKED_COLUMNS = ['Registration ID', 'Request ID', 'Submitted At', 'Created By User ID', 'Created By Name', 'Created By Role'];

function update_(sh, p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var h = header_(sh);
    var r = findRow_(sh, h.indexOf('Registration ID') + 1, p.id);
    if (r < 0) return { ok: false, error: 'not_found' };
    var range = sh.getRange(r, 1, 1, h.length);
    var row = range.getValues()[0];
    var before = {};
    Object.keys(p.fields || {}).forEach(function (k) {
      var c = h.indexOf(k);
      if (c < 0 || LOCKED_COLUMNS.indexOf(k) >= 0) return;
      var v = String(p.fields[k] == null ? '' : p.fields[k]);
      if (String(row[c]) !== v) { before[k] = String(row[c]); row[c] = v; }
    });
    var editedAt = h.indexOf('Last Edited At');
    var editedBy = h.indexOf('Last Edited By');
    if (editedAt >= 0) row[editedAt] = Utilities.formatDate(new Date(), 'Africa/Cairo', "yyyy-MM-dd HH:mm:ss");
    if (editedBy >= 0) row[editedBy] = String(p.editedBy || '');
    range.setValues([row]);
    return { ok: true, changed: before };
  } finally {
    lock.releaseLock();
  }
}

function remove_(sh, id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var h = header_(sh);
    var r = findRow_(sh, h.indexOf('Registration ID') + 1, id);
    if (r < 0) return { ok: false, error: 'not_found' };
    var vals = sh.getRange(r, 1, 1, h.length).getDisplayValues()[0];
    sh.deleteRow(r);
    var o = {};
    h.forEach(function (col, j) { o[col] = vals[j]; });
    return { ok: true, deleted: o };
  } finally {
    lock.releaseLock();
  }
}

function hmac_(secret, value) {
  var bytes = Utilities.computeHmacSha256Signature(value, secret, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
