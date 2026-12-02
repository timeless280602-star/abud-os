// ABUD macOS helper (JavaScript for Automation). Run: /usr/bin/osascript -l JavaScript macos.js '<json request>'
// Mirrors the read-only, typing and window-control modes of windows.ps1: list, context-foreground, type, ocr, agent-*. Prints {ok,value|error}.
// Frontmost app identity needs no permission; window titles and typing need Accessibility for ABUD OS.
ObjC.import('AppKit');
ObjC.import('ApplicationServices');

var BUNDLES = {
  'com.google.Chrome': 'chrome', 'com.apple.TextEdit': 'textedit', 'com.apple.Safari': 'safari', 'com.apple.finder': 'finder',
  'com.apple.Terminal': 'terminal', 'com.apple.Notes': 'notes', 'com.apple.iWork.Pages': 'pages', 'com.apple.iWork.Numbers': 'numbers',
  'com.apple.iWork.Keynote': 'keynote', 'com.apple.dt.Xcode': 'xcode', 'com.apple.calculator': 'calculator',
  'com.microsoft.edgemac': 'msedge', 'com.microsoft.Word': 'winword', 'com.microsoft.Excel': 'excel', 'com.microsoft.Powerpoint': 'powerpnt',
  'com.microsoft.VSCode': 'code', 'com.hnc.Discord': 'discord', 'com.spotify.client': 'spotify', 'com.obsproject.obs-studio': 'obs64'
};
// Typing goes only to the same two kinds of app as on Windows: the browser and the plain text editor.
var TYPING = { 'com.google.Chrome': 'chrome', 'com.apple.TextEdit': 'textedit' };
var NEEDS_AX = 'Izinkan ABUD OS di System Settings → Privacy & Security → Accessibility, lalu coba lagi.';

function str(v) { return v === undefined || v === null ? '' : ObjC.unwrap(v); }
function frontmost() { return $.NSWorkspace.sharedWorkspace.frontmostApplication; }
function started(app) { var d = app.launchDate; return d && !d.isNil() ? String(Math.round(d.timeIntervalSince1970 * 1000)) : '0'; }
function axTrusted() { try { return !!$.AXIsProcessTrusted(); } catch (e) { return false; } }
function processFor(pid) {
  var se = Application('System Events');
  var list = se.processes.whose({ unixId: pid });
  if (!list.length) throw new Error('Jendela target sudah ditutup.');
  return list[0];
}
function frontTitle(pid) {
  try { var w = processFor(pid).windows; return w.length ? String(w[0].name() || '') : ''; } catch (e) { return ''; }
}
function clean(s) { return String(s).replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, ' ').slice(0, 240); }
function modifiersDown() {
  // Shift, Control, Option, Command (NSEventModifierFlag masks).
  var f = Number($.NSEvent.modifierFlags);
  return (f & (0x20000 | 0x40000 | 0x80000 | 0x100000)) !== 0;
}

function list() {
  var apps = $.NSWorkspace.sharedWorkspace.runningApplications, out = [];
  var ax = axTrusted();
  for (var i = 0; i < apps.count; i++) {
    var a = apps.objectAtIndex(i), key = TYPING[str(a.bundleIdentifier)];
    if (!key || a.activationPolicy !== 0) continue;
    var pid = Number(a.processIdentifier);
    out.push({ handle: String(pid), pid: pid, started: started(a), title: ax ? clean(frontTitle(pid)) : str(a.localizedName), app: key });
  }
  return out;
}

function contextForeground(includeTitle) {
  var a = frontmost();
  if (!a || a.isNil()) return null;
  var key = BUNDLES[str(a.bundleIdentifier)];
  if (!key) return null;
  var pid = Number(a.processIdentifier), value = { app: key };
  if (includeTitle) value.title = axTrusted() ? clean(frontTitle(pid)) : '';
  var after = frontmost();
  if (!after || after.isNil() || Number(after.processIdentifier) !== pid) return null;
  return value;
}

function typeText(target, text) {
  if (!axTrusted()) throw new Error('Mengetik di Mac memerlukan izin Accessibility. ' + NEEDS_AX);
  if (typeof text !== 'string' || text.length < 1 || text.length > 2000 || /[\u0000-\u001f\u007f]/.test(text)) throw new Error('Ketik teks satu baris maksimal 2000 karakter, tanpa Enter/Tab.');
  var pid = Number(target && target.pid);
  var app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid);
  if (!app || app.isNil() || !TYPING[str(app.bundleIdentifier)] || started(app) !== String(target.started)) throw new Error('Target berubah; pilih ulang jendela di Pengaturan.');
  if (modifiersDown()) throw new Error('Lepaskan tombol Shift/Control/Option/Command sebelum pengetikan.');
  app.activateWithOptions(2); // NSApplicationActivateIgnoringOtherApps
  delay(0.35);
  if (Number(frontmost().processIdentifier) !== pid) throw new Error('macOS tidak memberi fokus. Klik kolom tujuan lalu coba lagi.');
  var proc = processFor(pid), focused;
  try { focused = proc.attributes.byName('AXFocusedUIElement').value(); } catch (e) { throw new Error('Kolom fokus tidak terbaca. ' + NEEDS_AX); }
  var role = '', subrole = '';
  try { role = String(focused.role()); } catch (e) { /* unknown role */ }
  try { subrole = String(focused.subrole()); } catch (e) { /* none */ }
  if (subrole === 'AXSecureTextField' || role === 'AXSecureTextField') throw new Error('Fokus bukan kolom teks yang diizinkan atau merupakan password.');
  if (['AXTextField', 'AXTextArea', 'AXComboBox', 'AXSearchField'].indexOf(role) < 0) throw new Error('Klik kolom teks yang mau diisi terlebih dahulu.');
  var se = Application('System Events');
  // Chunks with a focus check between them, like the per-character check on Windows.
  for (var i = 0; i < text.length; i += 24) {
    if (Number(frontmost().processIdentifier) !== pid) throw new Error('Fokus berpindah; pengetikan dihentikan. Sebagian teks mungkin sudah masuk.');
    if (modifiersDown()) throw new Error('Tombol modifier ditekan; pengetikan dihentikan. Sebagian teks mungkin sudah masuk.');
    se.keystroke(text.slice(i, i + 24));
  }
  return { status: 'Input teks dikirim ke jendela terpilih tanpa Enter; periksa hasil pada layar.', characters: text.length, app: TYPING[str(app.bundleIdentifier)] };
}

// Window control (agent-list / agent-inspect / agent-focus / agent-click), the macOS side of the UI Automation
// modes in windows.ps1. Same allow-list idea: only these apps, the front window of each, buttons pressed only by
// AXPress after the caller's confirmation, and never the contents of text fields or secure fields.
var AGENT = {
  'com.apple.TextEdit': 'textedit', 'com.apple.calculator': 'calculator', 'com.google.Chrome': 'chrome', 'com.microsoft.edgemac': 'msedge',
  'com.apple.Safari': 'safari', 'com.apple.finder': 'finder', 'com.microsoft.Word': 'winword', 'com.microsoft.Excel': 'excel',
  'com.microsoft.Powerpoint': 'powerpnt', 'com.microsoft.VSCode': 'code'
};
var KINDS = ['AXButton', 'AXMenuItem', 'AXMenuButton', 'AXPopUpButton', 'AXTab', 'AXRadioButton', 'AXCheckBox', 'AXStaticText', 'AXGroup', 'AXToolbar', 'AXTabGroup', 'AXSplitGroup', 'AXScrollArea', 'AXTextField', 'AXTextArea', 'AXWebArea', 'AXComboBox', 'AXSearchField'];
var TEXTUAL = ['AXTextField', 'AXTextArea', 'AXWebArea', 'AXComboBox', 'AXSearchField'];
var PRESSABLE = ['AXButton', 'AXMenuButton', 'AXPopUpButton', 'AXRadioButton', 'AXCheckBox', 'AXTab'];

function attempt(f, fallback) { try { var v = f(); return v === undefined || v === null ? fallback : v; } catch (e) { return fallback; } }
function frontWindow(pid) { var w = processFor(pid).windows; return w.length ? w[0] : null; }
function agentApp(target) {
  if (!axTrusted()) throw new Error('Kontrol jendela di Mac memerlukan izin Accessibility. ' + NEEDS_AX);
  var pid = Number(target && target.pid);
  var app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid);
  if (!app || app.isNil() || AGENT[str(app.bundleIdentifier)] !== String(target.app) || started(app) !== String(target.started)) throw new Error('Proses target berubah.');
  return app;
}
function agentList() {
  if (!axTrusted()) throw new Error('Daftar jendela di Mac memerlukan izin Accessibility. ' + NEEDS_AX);
  var apps = $.NSWorkspace.sharedWorkspace.runningApplications, out = [];
  for (var i = 0; i < apps.count && out.length < 40; i++) {
    var a = apps.objectAtIndex(i), key = AGENT[str(a.bundleIdentifier)];
    if (!key || a.activationPolicy !== 0) continue;
    var pid = Number(a.processIdentifier), title = clean(frontTitle(pid));
    if (!title) continue;
    out.push({ handle: String(pid), pid: pid, started: started(a), title: title, app: key });
  }
  return out;
}
function nameOf(el, role) {
  if (TEXTUAL.indexOf(role) >= 0) return '[kolom teks]';
  var n = attempt(function () { return el.name(); }, '') || attempt(function () { return el.description(); }, '') || attempt(function () { return el.title(); }, '');
  return clean(n).slice(0, 160);
}
// Breadth-first over at most 200 elements; runtimeId is the child-index path from the window, like UIA runtime ids.
function walk(win, visit) {
  var queue = [{ el: win, path: '0' }], visited = 0;
  while (queue.length && visited < 200) {
    var item = queue.shift(); visited++;
    var role = String(attempt(function () { return item.el.role(); }, ''));
    var sub = String(attempt(function () { return item.el.subrole(); }, ''));
    if (role === 'AXSecureTextField' || sub === 'AXSecureTextField') continue;
    if (visit(item.el, item.path, role) === true) return visited;
    if (TEXTUAL.indexOf(role) >= 0) continue; // never descend into documents or text fields
    var kids = attempt(function () { return item.el.uiElements(); }, []);
    for (var k = 0; k < kids.length && queue.length + visited < 200; k++) queue.push({ el: kids[k], path: item.path + '.' + k });
  }
  return visited;
}
function agentWindow(target) {
  agentApp(target);
  var win = frontWindow(Number(target.pid));
  if (!win || clean(attempt(function () { return win.name(); }, '')) !== String(target.title)) throw new Error('Judul jendela berubah sejak dipilih. Cari ulang target.');
  return win;
}
function agentFocus(target) {
  var app = agentApp(target), pid = Number(target.pid), win = agentWindow(target);
  attempt(function () { win.actions.byName('AXRaise').perform(); }, null);
  app.activateWithOptions(2);
  delay(0.3);
  if (Number(frontmost().processIdentifier) !== pid) throw new Error('macOS menolak fokus atau target berubah; klik jendela secara manual.');
  agentWindow(target);
  return { focused: true, app: String(target.app), title: String(target.title) };
}
function agentInspect(target) {
  var win = agentWindow(target), items = [];
  var visited = walk(win, function (el, path, role) {
    if (KINDS.indexOf(role) < 0 || items.length >= 100) return false;
    var name = nameOf(el, role), enabled = attempt(function () { return el.enabled(); }, true) !== false;
    items.push({ runtimeId: path, name: name, kind: role, invokable: PRESSABLE.indexOf(role) >= 0 && enabled && name.length > 0 && name !== '[kolom teks]' });
    return false;
  });
  return { controls: items, visited: visited, truncated: visited >= 200 || items.length >= 100 };
}
function agentClick(target, control) {
  var win = agentWindow(target), pid = Number(target.pid), clicked = false;
  if (!control || typeof control.runtimeId !== 'string' || typeof control.name !== 'string' || PRESSABLE.indexOf(control.kind) < 0) throw new Error('Kontrol tidak valid.');
  walk(win, function (el, path, role) {
    if (path !== control.runtimeId) return false;
    if (role !== control.kind || nameOf(el, role) !== control.name || attempt(function () { return el.enabled(); }, true) === false) throw new Error('Kontrol berubah; klik dibatalkan.');
    if (Number(frontmost().processIdentifier) !== pid) throw new Error('Fokus atau identitas target berubah; baca ulang jendela sebelum klik.');
    el.actions.byName('AXPress').perform();
    clicked = true;
    return true;
  });
  if (!clicked) throw new Error('Tombol berubah, tidak aktif, atau tidak ditemukan. Baca ulang jendela.');
  return { invoked: true, verified: false, name: control.name, note: 'Permintaan klik dikirim; baca ulang UI untuk memeriksa hasil.' };
}

// On-device text recognition (Vision, macOS 10.15+) of an image file ABUD wrote itself. Nothing leaves the Mac.
function ocr(path) {
  if (typeof path !== 'string' || !/^\/.{1,1000}\.png$/.test(path)) throw new Error('Path gambar OCR tidak valid.');
  ObjC.import('Vision');
  if (typeof $.VNRecognizeTextRequest === 'undefined' || !$.VNRecognizeTextRequest) throw new Error('OCR Vision butuh macOS 10.15 atau lebih baru.');
  var url = $.NSURL.fileURLWithPath(path);
  var request = $.VNRecognizeTextRequest.alloc.init;
  request.setRecognitionLevel(0); // accurate
  request.setUsesLanguageCorrection(true);
  var handler = $.VNImageRequestHandler.alloc.initWithURLOptions(url, $.NSDictionary.dictionary);
  var error = $();
  if (!handler.performRequestsError($.NSArray.arrayWithObject(request), error)) throw new Error('Vision gagal membaca gambar: ' + str(error.localizedDescription));
  var results = request.results, lines = [];
  for (var i = 0; results && i < results.count && lines.length < 400; i++) {
    var obs = results.objectAtIndex(i), cand = obs.topCandidates(1).firstObject;
    if (!cand || cand.isNil()) continue;
    var b = obs.boundingBox;
    // Vision boxes are normalised with the origin bottom-left; report top-left like Windows.
    lines.push({ text: str(cand.string), confidence: Math.round(Number(cand.confidence) * 100) / 100, box: [b.origin.x, 1 - b.origin.y - b.size.height, b.size.width, b.size.height].map(function (v) { return Math.round(v * 1000) / 1000; }) });
  }
  return { engine: 'macOS Vision', lines: lines };
}

function run(argv) {
  try {
    var request = JSON.parse(argv[0] || '{}'), value;
    if (request.mode === 'list') value = list();
    else if (request.mode === 'context-foreground') value = contextForeground(request.includeTitle === true);
    else if (request.mode === 'type') value = typeText(request.target, request.text);
    else if (request.mode === 'ocr') value = ocr(request.path);
    else if (request.mode === 'agent-list') value = agentList();
    else if (request.mode === 'agent-inspect') value = agentInspect(request.target);
    else if (request.mode === 'agent-focus') value = agentFocus(request.target);
    else if (request.mode === 'agent-click') value = agentClick(request.target, request.control);
    else throw new Error('Operasi ini belum tersedia di macOS.');
    return JSON.stringify({ ok: true, value: value === undefined ? null : value });
  } catch (e) {
    return JSON.stringify({ ok: false, error: String(e && e.message || e) });
  }
}
