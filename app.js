// 데이터 실습실: Python(Pyodide) · SQL(DuckDB-WASM) · R(webR) 을 브라우저 안에서만 실행
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
const DUCKDB = 'https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.29.0/+esm';
const WEBR = 'https://webr.r-wasm.org/v0.5.4/webr.mjs';

const LANGS = {
  python: { file: 'main.py', mode: 'python', title: 'PYTHON TERMINAL', color: 'var(--py)', cmd: '$ python main.py',
    hint: '코드를 작성하고 실행 버튼을 누르거나 Ctrl+Enter를 눌러주세요.',
    code: `import pandas as pd

# 1. 타이타닉 데이터 로드
df = pd.read_csv('titanic.csv')

# 2. 생존자(Survived=1)의 평균 연령 계산
avg_age = df[df['Survived'] == 1]['Age'].mean()

print(f"--- 분석 결과 ---")
print(f"타이타닉 생존자의 평균 연령은 {avg_age:.1f}세 입니다.")
` },
  sql: { file: 'analysis.sql', mode: 'text/x-sql', title: 'QUERY RESULT (DUCKDB)', color: 'var(--sql)', cmd: 'duckdb> analysis.sql',
    hint: 'SQL 쿼리를 작성하고 실행 버튼을 누르거나 Ctrl+Enter를 눌러주세요.',
    code: `SELECT Survived, AVG(Age) AS avg_age
FROM titanic
GROUP BY Survived
ORDER BY Survived ASC;
` },
  r: { file: 'main.R', mode: 'r', title: 'R CONSOLE', color: 'var(--r)', cmd: '> source("main.R")',
    hint: 'R 코드를 작성하고 실행 버튼을 누르거나 Ctrl+Enter를 눌러주세요.',
    code: `df <- read.csv("titanic.csv")

# 생존 여부별 평균 연령
aggregate(Age ~ Survived, data = df, FUN = mean)
` },
};

const $ = (id) => document.getElementById(id);
const files = [];            // {name, table, varName, text, encoding, rows, sample}
const engines = {};          // 로드된 엔진 (python / sql / r)
const loading = {};          // 엔진 로딩 Promise
let lang = 'python';
let running = false;

// ---------- 에디터 ----------
const docs = Object.fromEntries(Object.entries(LANGS).map(([k, v]) =>
  [k, CodeMirror.Doc(localStorage.getItem('dp:code:' + k) ?? v.code, v.mode)]));
const cm = CodeMirror($('editor'), {
  value: docs.python, lineNumbers: true, indentUnit: 4,
  extraKeys: { 'Ctrl-Enter': run, 'Cmd-Enter': run, Tab: (c) => c.replaceSelection('    ') },
});

// 언어별 터미널 출력 영역
const outs = Object.fromEntries(Object.keys(LANGS).map((k) => {
  const d = document.createElement('div');
  d.hidden = k !== 'python';
  d.innerHTML = `<div class="hint">${LANGS[k].hint}</div>`;
  $('output').append(d);
  return [k, d];
}));

function setLang(next) {
  lang = next;
  cm.swapDoc(docs[next]);
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.lang === next);
  for (const [k, d] of Object.entries(outs)) d.hidden = k !== next;
  $('filename').textContent = LANGS[next].file;
  $('termTitle').textContent = LANGS[next].title;
  document.documentElement.style.setProperty('--accent', LANGS[next].color);
  if (next === 'sql') showTables();
  cm.focus();
}

// ---------- 출력 ----------
function print(text, cls) {
  const s = document.createElement('div');
  if (cls) s.className = cls;
  s.textContent = text || '\u00a0';
  outs[lang].append(s);
  outs[lang].parentElement.scrollTop = 1e9;
}
function printNode(node) { outs[lang].append(node); outs[lang].parentElement.scrollTop = 1e9; }
function status(text, busy) {
  $('runtime').innerHTML = `<i class="dot"></i>Runtime: ${text}`;
  $('runtime').classList.toggle('busy', !!busy);
}
function htmlTable(cols, rows) {
  const t = document.createElement('table');
  const tr = (cells, tag) => '<tr>' + cells.map((c) => `<${tag}>${esc(c)}</${tag}>`).join('') + '</tr>';
  t.innerHTML = tr(cols, 'th') + rows.map((r) => tr(r, 'td')).join('');
  return t;
}
const esc = (v) => String(v ?? 'NULL').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
function showTables() {
  if (outs.sql.childElementCount <= 2) {
    outs.sql.innerHTML = `<div class="hint">${LANGS.sql.hint}</div><div>사용 가능한 테이블: ${files.map((f) => f.table).join(', ') || '없음'}</div>`;
  }
}

// ---------- CSV ----------
function parseCSV(text, max) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); f = ''; rows.push(row); row = [];
      if (rows.length >= max) return rows;
    } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
console.assert(JSON.stringify(parseCSV('a,"b,""c"""\r\n1,2', 9)) === '[["a","b,\\"c\\""],["1","2"]]', 'parseCSV self-check');

function decode(buf) {
  try { return [new TextDecoder('utf-8', { fatal: true }).decode(buf), 'UTF-8']; }
  catch { return [new TextDecoder('euc-kr').decode(buf), 'EUC-KR']; }
}
const ident = (s) => s.replace(/\.csv$/i, '').replace(/[^\w가-힣]/g, '_').replace(/^(\d)/, '_$1');
const sqlName = (t) => (/^[a-z_][a-z0-9_]*$/i.test(t) ? t : `"${t}"`);

async function addFile(name, buf, table) {
  const [text, encoding] = decode(buf);
  const rows = parseCSV(text, 6);
  const f = {
    name, text, encoding, table: table || 'tb_' + ident(name), varName: 'df_' + ident(name),
    sample: rows,
    // shortcut: 줄바꿈 수로 행 수를 셈 (따옴표 안 줄바꿈이 있으면 조금 틀림), 정확한 값은 SQL COUNT(*)로
    rowCount: text.split('\n').filter((l) => l.trim()).length - 1,
  };
  const old = files.findIndex((x) => x.name === name);
  if (old >= 0) files.splice(old, 1, f); else files.push(f);
  $('encoding').textContent = encoding;
  renderFiles();
  await Promise.all(Object.keys(engines).map((k) => loadInto(k, f)));
  if (lang === 'sql') showTables();
  return f;
}

async function loadInto(kind, f) {
  const bytes = new TextEncoder().encode(f.text);
  if (kind === 'python') engines.python.FS.writeFile('/home/pyodide/' + f.name, bytes);
  if (kind === 'r') await engines.r.FS.writeFile('/home/web_user/' + f.name, bytes);
  if (kind === 'sql') {
    await engines.sql.db.registerFileText(f.name, f.text);
    await engines.sql.conn.query(`CREATE OR REPLACE TABLE ${sqlName(f.table)} AS SELECT * FROM read_csv_auto('${f.name.replace(/'/g, "''")}')`);
  }
}

async function handleUpload(list) {
  for (const file of list) {
    if (!/\.csv$/i.test(file.name)) { print(`CSV 파일만 업로드할 수 있습니다: ${file.name}`, 'err'); continue; }
    try {
      const f = await addFile(file.name, await file.arrayBuffer());
      print(`업로드 완료: ${f.name} (${f.encoding}, 약 ${f.rowCount}행) → SQL 테이블 ${f.table}`, 'cmd');
    } catch (e) { print(`업로드 실패: ${file.name} — ${e.message}`, 'err'); }
  }
}

function renderFiles() {
  $('files').innerHTML = '';
  $('dataList').innerHTML = '';
  for (const f of files) {
    const badge = document.createElement('button');
    badge.textContent = '▦ ' + f.name.replace(/\.csv$/i, '');
    badge.title = '클릭하면 현재 언어의 불러오기 코드 삽입';
    badge.onclick = () => insertCode(lang, f, true);
    $('files').append(badge);

    const card = document.createElement('div');
    card.className = 'data-card';
    const [head = [], ...body] = f.sample;
    const isNum = head.map((_, i) => body.every((r) => r[i] === '' || r[i] === undefined || !isNaN(+r[i])));
    card.innerHTML = `<h3>${esc(f.name)}</h3>
      <div class="meta">약 ${f.rowCount}행 · ${head.length}열 · ${f.encoding} · SQL 테이블 <code>${esc(f.table)}</code></div>
      <div class="meta">${head.map((h, i) => `${esc(h)} <i>${isNum[i] ? '숫자' : '문자'}</i>`).join(', ')}</div>`;
    const wrap = document.createElement('div');
    wrap.className = 'scroll';
    wrap.append(htmlTable(head, body));
    const acts = document.createElement('div');
    acts.className = 'actions';
    for (const [k, label] of [['python', 'Python에 삽입'], ['sql', 'SQL에 삽입'], ['r', 'R에 삽입']]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => insertCode(k, f, false);
      acts.append(b);
    }
    card.append(wrap, acts);
    $('dataList').append(card);
  }
}

function insertCode(target, f, atCursor) {
  const snippet = {
    python: `${/import pandas/.test(docs.python.getValue()) ? '' : 'import pandas as pd\n'}${f.varName} = pd.read_csv('${f.name}')\nprint(${f.varName}.head())\n`,
    sql: `SELECT * FROM ${sqlName(f.table)} LIMIT 10;\n`,
    r: `${f.varName} <- read.csv("${f.name}")\nhead(${f.varName})\n`,
  }[target];
  if (target !== lang) setLang(target);
  const doc = docs[target];
  if (atCursor) doc.replaceSelection(snippet);
  else if (!doc.getValue().trim() || !confirm('기존 코드 뒤에 추가할까요?\n[취소]를 누르면 기존 코드를 지우고 교체합니다.')) doc.setValue(snippet);
  else doc.setValue(doc.getValue().replace(/\s*$/, '\n\n') + snippet);
  cm.focus();
}

// ---------- 엔진 ----------
function engine(kind) {
  return (loading[kind] ??= (async () => {
    status(`${{ python: 'Python', sql: 'DuckDB', r: 'R' }[kind]} 환경 설치 중… (처음 한 번 10~20초)`, true);
    if (kind === 'python') {
      const { loadPyodide } = await import(PYODIDE + 'pyodide.mjs');
      const py = await loadPyodide({ indexURL: PYODIDE });
      await py.loadPackage('pandas', { messageCallback: () => {} });
      engines.python = py;
    }
    if (kind === 'sql') {
      const duckdb = await import(DUCKDB);
      const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
      const url = URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' }));
      const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(url));
      await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
      URL.revokeObjectURL(url);
      engines.sql = { db, conn: await db.connect() };
    }
    if (kind === 'r') {
      const { WebR } = await import(WEBR);
      const webR = new WebR();
      await webR.init();
      engines.r = webR;
    }
    for (const f of files) await loadInto(kind, f);
    return engines[kind];
  })().catch((e) => { delete loading[kind]; throw e; }));
}

const MPL_SETUP = `
import matplotlib
matplotlib.use('AGG')
import matplotlib.pyplot as plt, io, base64, js
def _dp_flush(*a, **k):
    for n in plt.get_fignums():
        buf = io.BytesIO()
        plt.figure(n).savefig(buf, format='png', bbox_inches='tight', dpi=110)
        js._dpShowPlot(base64.b64encode(buf.getvalue()).decode())
    plt.close('all')
plt.show = _dp_flush
`;
window._dpShowPlot = (b64) => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; img.alt = '그래프'; printNode(img); };

async function runPython(code) {
  const py = await engine('python');
  status('Python 실행 중…', true);
  py.setStdout({ batched: (s) => print(s) });
  py.setStderr({ batched: (s) => print(s, 'err') });
  await py.loadPackagesFromImports(code, { messageCallback: () => {} });
  const mpl = /matplotlib|seaborn/.test(code);
  if (mpl && !py._dpMpl) { py.runPython(MPL_SETUP); py._dpMpl = true; }
  try { await py.runPythonAsync(code); }
  catch (e) {
    const msg = String(e.message);
    const i = msg.indexOf('File "<exec>"');   // Pyodide 내부 호출 줄은 빼고 사용자 코드부터 표시
    print(i >= 0 ? 'Traceback (most recent call last):\n  ' + msg.slice(i) : msg, 'err');
  }
  if (py._dpMpl) py.runPython('_dp_flush()');
}

async function runSQL(code) {
  const { conn } = await engine('sql');
  status('쿼리 실행 중…', true);
  for (const stmt of splitSQL(code)) {
    const t0 = performance.now();
    const res = await conn.query(stmt);
    const cols = res.schema.fields.map((f) => f.name);
    const rows = res.toArray().map((r) => { const o = r.toJSON(); return cols.map((c) => fmt(o[c])); });
    if (cols.length) printNode(htmlTable(cols, rows.slice(0, 1000)));
    print(`${rows.length}행${rows.length > 1000 ? ' (앞 1000행만 표시)' : ''} · ${(performance.now() - t0).toFixed(0)}ms`, 'cmd');
  }
}
// 따옴표 밖의 ; 로 문장을 나눔 (주석만 남은 조각은 버림)
function splitSQL(code) {
  const out = []; let cur = '', q = null;
  for (const c of code) {
    if (q) { if (c === q) q = null; } else if (c === "'" || c === '"') q = c;
    else if (c === ';') { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  out.push(cur);
  return out.filter((s) => s.replace(/--.*$/gm, '').trim());
}
console.assert(JSON.stringify(splitSQL("SELECT 'a;b'; -- x\nSELECT 2;\n")) === `["SELECT 'a;b'"," -- x\\nSELECT 2"]`, 'splitSQL self-check');
const fmt = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'bigint' ? v.toString()
  : typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(6) : v instanceof Date ? v.toISOString() : v);

async function runR(code) {
  const webR = await engine('r');
  status('R 실행 중…', true);
  const shelter = await new webR.Shelter();
  try {
    const cap = await shelter.captureR(code, { withAutoprint: true, captureStreams: true, captureConditions: false, captureGraphics: { width: 640, height: 420 } });
    for (const o of cap.output) print(o.data, o.type === 'stderr' ? 'err' : '');
    for (const img of cap.images) {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      printNode(c);
    }
  } finally { shelter.purge(); }
}

async function run() {
  if (running) return;
  running = true;
  $('runBtn').disabled = true;
  const code = cm.getValue();
  print(LANGS[lang].cmd, 'cmd');
  try { await { python: runPython, sql: runSQL, r: runR }[lang](code); status('Ready'); }
  catch (e) { print(e.message || String(e), 'err'); status('Ready (오류)'); }
  finally { running = false; $('runBtn').disabled = false; }
}

// ---------- UI 연결 ----------
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => setLang(b.dataset.lang);
$('runBtn').onclick = run;
$('clearBtn').onclick = () => { outs[lang].innerHTML = `<div class="hint">${LANGS[lang].hint}</div>`; if (lang === 'sql') showTables(); };
$('saveBtn').onclick = () => {
  for (const k in docs) localStorage.setItem('dp:code:' + k, docs[k].getValue());
  $('saveBtn').textContent = '저장됨 ✓';
  setTimeout(() => ($('saveBtn').textContent = '저장'), 1500);
};
$('guideBtn').onclick = () => $('guide').showModal();
$('togglePanel').onclick = () => {
  const hidden = $('layout').classList.toggle('no-panel');
  $('togglePanel').textContent = hidden ? '데이터 패널 열기' : '데이터 패널 닫기';
  cm.refresh();
};
$('uploadBtn').onclick = () => $('fileInput').click();
$('fileInput').onchange = (e) => { handleUpload(e.target.files); e.target.value = ''; };
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); } });

const ws = document.querySelector('.workspace');
ws.addEventListener('dragover', (e) => { e.preventDefault(); $('dropzone').classList.add('drag'); });
ws.addEventListener('dragleave', (e) => { if (!ws.contains(e.relatedTarget)) $('dropzone').classList.remove('drag'); });
ws.addEventListener('drop', (e) => { e.preventDefault(); $('dropzone').classList.remove('drag'); handleUpload(e.dataTransfer.files); });

function dragger(handle, onMove) {
  handle.addEventListener('pointerdown', (e) => {
    handle.setPointerCapture(e.pointerId);
    const move = (ev) => { onMove(ev); cm.refresh(); };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', () => handle.removeEventListener('pointermove', move), { once: true });
  });
}
dragger($('hsplit'), (e) => {
  const r = ws.getBoundingClientRect();
  const statusH = document.querySelector('.status').offsetHeight;
  ws.style.setProperty('--term-h', Math.max(80, Math.min(r.height - 160, r.bottom - e.clientY - statusH)) + 'px');
});
dragger($('vsplit'), (e) => {
  const r = $('layout').getBoundingClientRect();
  $('layout').style.setProperty('--panel-w', Math.max(260, Math.min(r.width - 420, r.right - e.clientX - 12)) + 'px');
});

// 기본 예제 데이터 (SQL 테이블 이름은 titanic)
fetch('data/titanic.csv').then((r) => r.arrayBuffer()).then((b) => addFile('titanic.csv', b, 'titanic'))
  .then(() => { showTables(); $('encoding').textContent = 'UTF-8'; });
if (!localStorage.getItem('dp:guided')) { localStorage.setItem('dp:guided', '1'); $('guide').showModal(); }
setLang('python');
