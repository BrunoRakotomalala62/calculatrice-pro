/* ===== Moteur d'évaluation ===== */
const ANGLE = { DEG: Math.PI / 180, RAD: 1, GRAD: Math.PI / 200 };
const toRad = v => v * ANGLE[state.angle];
const fromRad = v => v / ANGLE[state.angle];

const BUILTIN = {
  // trigonométrie (unité selon le mode DEG/RAD/GRAD)
  sin: x => Math.sin(toRad(x)), cos: x => Math.cos(toRad(x)), tan: x => Math.tan(toRad(x)),
  asin: x => fromRad(Math.asin(x)), acos: x => fromRad(Math.acos(x)), atan: x => fromRad(Math.atan(x)),
  // hyperboliques (sans unité)
  sinh: x => Math.sinh(x), cosh: x => Math.cosh(x), tanh: x => Math.tanh(x),
  asinh: x => Math.asinh(x), acosh: x => Math.acosh(x), atanh: x => Math.atanh(x),
  // logarithmes, racines, divers
  deg: x => x * Math.PI / 180, ln: x => Math.log(x), log: x => Math.log10(x),
  log2: x => Math.log2(x), exp: x => Math.exp(x), sqrt: x => Math.sqrt(x),
  cbrt: x => Math.cbrt(x), abs: x => Math.abs(x), sign: x => Math.sign(x),
  round: x => Math.round(x), floor: x => Math.floor(x), ceil: x => Math.ceil(x),
  // 2 arguments
  min: (a, b) => Math.min(a, b), max: (a, b) => Math.max(a, b),
  pow: (a, b) => Math.pow(a, b), hypot: (a, b) => Math.hypot(a, b),
  ncr: (n, r) => fact(n) / (fact(r) * fact(n - r)),
  npr: (n, r) => fact(n) / fact(n - r)
};
const TWO_ARG = ['min', 'max', 'pow', 'hypot', 'ncr', 'npr'];
const CONSTANTS = { pi: Math.PI, e: Math.E };
let userDefs = {};   // { name: {type:'var'|'func', value|params+body, bodySrc} }

/* --- Tokenizer --- */
function tokenize(src) {
  const tokens = []; let i = 0;
  const isDigit = c => c >= '0' && c <= '9';
  const isAlpha = c => /[a-zA-Z_]/.test(c);
  const prevMulBefore = () => {
    const p = tokens[tokens.length - 1];
    if (!p) return false;
    if (p.t === 'num') return true;
    return p.t === ')' || p.t === '!';
  };
  const prevStartsAtom = () => {
    const p = tokens[tokens.length - 1];
    if (!p) return false;
    if (p.t === 'num' || p.t === 'name') return true;
    return p.t === ')' || p.t === '!';
  };
  const pushMul = () => tokens.push({ t: '*' });
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (isDigit(c) || (c === '.' && isDigit(src[i+1]))) {
      if (prevStartsAtom()) pushMul();
      let j = i; while (j < src.length && (isDigit(src[j]) || src[j] === '.')) j++;
      tokens.push({ t: 'num', v: parseFloat(src.slice(i, j)) }); i = j; continue;
    }
    if (isAlpha(c)) {
      if (prevStartsAtom()) pushMul();
      let j = i; while (j < src.length && /[a-zA-Z_0-9]/.test(src[j])) j++;
      tokens.push({ t: 'name', v: src.slice(i, j) }); i = j; continue;
    }
    if (c === '(') { if (prevMulBefore()) pushMul(); tokens.push({ t: c }); i++; continue; }
    if ('+-*/^%(),!'.includes(c)) { tokens.push({ t: c }); i++; continue; }
    throw new Error('Caractère inconnu : "' + c + '"');
  }
  return tokens;
}

/* --- Parser (précédence : + - < * / % < ^ unaire !) --- */
function parse(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function parseExpr() {
    let node = parseTerm();
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = next().t; node = { op, a: node, b: parseTerm() };
    }
    return node;
  }
  function parseTerm() {
    let node = parseUnary();
    while (peek() && (peek().t === '*' || peek().t === '/' || peek().t === '%')) {
      const op = next().t; node = { op, a: node, b: parseUnary() };
    }
    return node;
  }
  function parseUnary() {
    if (peek() && peek().t === '-') { next(); return { op: 'neg', a: parseUnary() }; }
    if (peek() && peek().t === '+') { next(); return parseUnary(); }
    return parsePower();
  }
  function parsePower() {
    let node = parsePostfix();
    if (peek() && peek().t === '^') { next(); return { op: '^', a: node, b: parseUnary() }; }
    return node;
  }
  function parsePostfix() {
    let node = parseAtom();
    while (peek() && peek().t === '!') { next(); node = { op: 'fact', a: node }; }
    return node;
  }
  function parseAtom() {
    const tk = next();
    if (!tk) throw new Error('Expression incomplète');
    if (tk.t === 'num') return { op: 'num', v: tk.v };
    if (tk.t === 'name') {
      const name = tk.v;
      if (peek() && peek().t === '(') { // appel de fonction
        next(); const args = [];
        if (peek() && peek().t !== ')') {
          args.push(parseExpr());
          while (peek() && peek().t === ',') { next(); args.push(parseExpr()); }
        }
        if (!peek() || next().t !== ')') throw new Error('")" manquante après ' + name);
        return { op: 'call', name, args };
      }
      return { op: 'name', name };
    }
    if (tk.t === '(') {
      const node = parseExpr();
      if (!peek() || next().t !== ')') throw new Error('")" manquante');
      return node;
    }
    throw new Error('Token inattendu : "' + tk.t + '"');
  }

  const node = parseExpr();
  if (pos < tokens.length) throw new Error('Fin d\'expression inattendue');
  return node;
}

/* --- Évaluateur --- */
function fact(n) {
  if (n < 0 || n !== Math.floor(n)) throw new Error('Factorielle : entier positif requis');
  if (n > 170) throw new Error('Factorielle trop grande');
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
}

function evalNode(node, scope) {
  switch (node.op) {
    case 'num': return node.v;
    case 'neg': return -evalNode(node.a, scope);
    case '+': return evalNode(node.a, scope) + evalNode(node.b, scope);
    case '-': return evalNode(node.a, scope) - evalNode(node.b, scope);
    case '*': return evalNode(node.a, scope) * evalNode(node.b, scope);
    case '/': {
      const d = evalNode(node.b, scope);
      if (d === 0) throw new Error('Division par zéro');
      return evalNode(node.a, scope) / d;
    }
    case '%': return evalNode(node.a, scope) % evalNode(node.b, scope);
    case '^': return Math.pow(evalNode(node.a, scope), evalNode(node.b, scope));
    case 'fact': return fact(evalNode(node.a, scope));
    case 'name': {
      const n = node.name;
      if (scope && n in scope) return scope[n];
      if (n in CONSTANTS) return CONSTANTS[n];
      if (n === 'ans') return state.ans;
      if (n in userDefs && userDefs[n].type === 'var') return userDefs[n].value;
      throw new Error('Nom inconnu : ' + n);
    }
    case 'call': {
      const fn = BUILTIN[node.name];
      if (fn) {
        const args = node.args.map(a => evalNode(a, scope));
        if (TWO_ARG.includes(node.name)) {
          if (args.length !== 2) throw new Error(node.name + ' attend 2 arguments');
          return fn(args[0], args[1]);
        }
        if (args.length !== 1) throw new Error(node.name + ' attend 1 argument');
        return fn(args[0]);
      }
      const def = userDefs[node.name];
      if (def && def.type === 'func') {
        if (node.args.length !== def.params.length)
          throw new Error(node.name + ' attend ' + def.params.length + ' argument(s)');
        const local = Object.create(scope || null);
        def.params.forEach((p, i) => { local[p] = evalNode(node.args[i], scope); });
        return evalNode(def.body, local);
      }
      throw new Error('Fonction inconnue : ' + node.name);
    }
  }
  throw new Error('Erreur interne');
}

function evaluate(src) {
  const node = parse(tokenize(src));
  return evalNode(node, null);
}

/* ===== Interface ===== */
const state = { expr: '', ans: 0, history: [], angle: 'RAD', mem: 0 };
const $ = id => document.getElementById(id);
const exprLine = $('exprLine'), resultLine = $('resultLine'), histLine = $('histLine');

function renderMode() {
  document.querySelectorAll('#angleSeg button').forEach(b =>
    b.classList.toggle('active', b.dataset.mode === state.angle));
  $('memInd').classList.toggle('on', state.mem !== 0);
}

function fmt(n) {
  if (!isFinite(n)) return '∞';
  if (Math.abs(n - Math.round(n)) < 1e-12) {
    const s = Math.round(n).toString();
    return Math.abs(n) >= 1e15 ? n.toExponential(6) : s;
  }
  return parseFloat(n.toPrecision(12)).toString();
}

function livePreview() {
  const src = state.expr;
  exprLine.textContent = src;
  if (!src.trim()) { resultLine.textContent = ''; resultLine.className = 'result'; return; }
  try {
    resultLine.textContent = '= ' + fmt(evaluate(src));
    resultLine.className = 'result';
  } catch (e) {
    resultLine.textContent = '';
  }
}

function compute() {
  const src = state.expr.trim();
  if (!src) return;
  try {
    const value = evaluate(src);
    state.ans = value;
    histLine.textContent = src + ' =';
    resultLine.textContent = fmt(value);
    resultLine.className = 'result';
    state.history.unshift({ src, value });
    state.history = state.history.slice(0, 200);
    state.expr = '';
    exprLine.textContent = '';
    saveAll(); renderHist();
  } catch (e) {
    resultLine.textContent = e.message;
    resultLine.className = 'result err';
  }
}

/* --- Ligne de commande : définitions --- */
function runCommand(raw) {
  const src = raw.trim();
  if (!src) return;
  try {
    // supprimer f / supprimer x
    let m = src.match(/^supprimer\s+([a-zA-Z_][a-zA-Z_0-9]*)$/);
    if (m) {
      if (userDefs[m[1]]) { delete userDefs[m[1]]; saveAll(); renderDefs(); flash('Définition « ' + m[1] + ' » supprimée', true); }
      else throw new Error('Aucune définition nommée « ' + m[1] + ' »');
      return;
    }
    // définition de fonction : nom(params) = corps
    m = src.match(/^([a-zA-Z_][a-zA-Z_0-9]*)\s*\(\s*([a-zA-Z_,\s]*)\)\s*=\s*(.+)$/);
    if (m) {
      const name = m[1], bodySrc = m[3].trim();
      const params = m[2].trim() ? m[2].split(',').map(s => s.trim()) : [];
      if (params.some(p => !/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(p))) throw new Error('Paramètres invalides');
      if (params.includes(name)) throw new Error('La fonction ne peut pas porter le nom d\'un paramètre');
      if (BUILTIN[name] || name in CONSTANTS) throw new Error('« ' + name + ' » est déjà une fonction intégrée');
      const body = parse(tokenize(bodySrc)); // validation de syntaxe
      userDefs[name] = { type: 'func', params, body, bodySrc };
      saveAll(); renderDefs();
      flash('Fonction ' + name + '(' + params.join(', ') + ') définie', true);
      return;
    }
    // définition de variable : nom = expression
    m = src.match(/^([a-zA-Z_][a-zA-Z_0-9]*)\s*=\s*(.+)$/);
    if (m && !(BUILTIN[m[1]] || m[1] in CONSTANTS)) {
      const name = m[1], value = evaluate(m[2]);
      userDefs[name] = { type: 'var', value };
      saveAll(); renderDefs();
      flash(name + ' = ' + fmt(value), true);
      return;
    }
    // sinon : expression simple
    const value = evaluate(src);
    state.ans = value; state.history.unshift({ src, value });
    histLine.textContent = src + ' =';
    resultLine.textContent = fmt(value);
    resultLine.className = 'result';
    saveAll(); renderHist();
  } catch (e) {
    flash(e.message, false);
  }
}

function flash(msg, ok) {
  resultLine.textContent = msg;
  resultLine.className = 'result ' + (ok ? 'assigned' : 'err');
}

/* --- Pavé --- */
const MEM_KEYS = ['MC', 'MR', 'M+', 'M-', 'MS'];
document.querySelectorAll('#pad .key[data-k]').forEach(btn => {
  btn.addEventListener('click', () => {
    const k = btn.dataset.k;
    if (k === 'DEL') state.expr = state.expr.slice(0, -1);
    else if (k === '=') { compute(); return; }
    else if (k === 'CMD') { toggleCmd(); return; }
    else if (k === 'CE') { state.expr = ''; histLine.textContent = ''; livePreview(); return; }
    else if (k === 'C') { clearEverything(); return; }
    else if (MEM_KEYS.includes(k)) { memoryOp(k); return; }
    else state.expr += k;
    livePreview();
  });
});
function clearEverything() {
  state.expr = '';
  state.ans = 0;
  state.history = [];
  histLine.textContent = '';
  resultLine.textContent = '';
  resultLine.className = 'result';
  exprLine.textContent = '';
  saveAll(); renderHist();
  flash('Tout effacé', true);
}

/* --- Mode d'angle --- */
document.querySelectorAll('#angleSeg button').forEach(b => {
  b.addEventListener('click', () => { state.angle = b.dataset.mode; saveAll(); renderMode(); livePreview(); });
});

/* --- Mémoire --- */
function currentValue() {
  try { return evaluate(state.expr.trim() || 'ans'); }
  catch (e) { return state.ans; }
}
function memoryOp(op) {
  const v = currentValue();
  if (op === 'MC') { state.mem = 0; flash('Mémoire effacée', true); }
  else if (op === 'MS') { state.mem = v; flash('Mémorisé : ' + fmt(v), true); }
  else if (op === 'M+') { state.mem += v; flash('M = ' + fmt(state.mem), true); }
  else if (op === 'M-') { state.mem -= v; flash('M = ' + fmt(state.mem), true); }
  else if (op === 'MR') { state.expr += fmt(state.mem); livePreview(); return; }
  saveAll(); renderMode();
}

/* --- Barre de commande --- */
const cmdbar = $('cmdbar'), cmdInput = $('cmdInput');
function toggleCmd() {
  cmdbar.classList.toggle('open');
  if (cmdbar.classList.contains('open')) cmdInput.focus();
}
$('cmdRun').addEventListener('click', () => { runCommand(cmdInput.value); cmdInput.value = ''; });
cmdInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') { runCommand(cmdInput.value); cmdInput.value = ''; }
});

/* --- Panneaux --- */
const panels = { tabHist: 'panelHist', tabDefs: 'panelDefs', tabHelp: 'panelHelp' };
Object.entries(panels).forEach(([tab, panel]) => {
  $(tab).addEventListener('click', () => {
    const wasOpen = $(panel).classList.contains('open');
    Object.values(panels).forEach(p => $(p).classList.remove('open'));
    Object.keys(panels).forEach(t => $(t).classList.remove('active'));
    if (!wasOpen) { $(panel).classList.add('open'); $(tab).classList.add('active'); }
    if (panel === 'panelDefs') renderDefs();
    if (panel === 'panelHist') renderHist();
  });
});
Object.values(panels).forEach(p => $(p).addEventListener('click', e => {
  if (e.target === $(p)) { $(p).classList.remove('open'); Object.keys(panels).forEach(t => $(t).classList.remove('active')); }
}));

function renderHist() {
  const body = $('histBody');
  if (!state.history.length) { body.innerHTML = '<div class="empty">Aucun calcul pour l\'instant.</div>'; return; }
  body.innerHTML = state.history.map(h =>
    '<div class="item clickable" data-src="' + h.src.replace(/"/g, '&quot;') + '">' +
    '<div class="src">' + h.src + '</div><div class="val">= ' + fmt(h.value) + '</div></div>').join('');
  body.querySelectorAll('.item').forEach(el => el.addEventListener('click', () => {
    state.expr = el.dataset.src; livePreview();
    closePanels();
  }));
}
function renderDefs() {
  const body = $('defsBody');
  const names = Object.keys(userDefs);
  if (!names.length) { body.innerHTML = '<div class="empty">Aucune variable ou fonction.<br>Utilisez le bouton ƒ(x) pour en définir.</div>'; return; }
  body.innerHTML = names.map(n => {
    const d = userDefs[n];
    const head = d.type === 'func'
      ? n + '(' + d.params.join(', ') + ') = ' + d.bodySrc
      : n + ' = ' + fmt(d.value);
    return '<div class="item clickable" data-name="' + n + '"><div class="src">' + head + '</div>' +
      '<div class="meta">Touchez pour insérer dans le calcul</div></div>';
  }).join('');
  body.querySelectorAll('.item').forEach(el => el.addEventListener('click', () => {
    state.expr += (userDefs[el.dataset.name].type === 'func' ? el.dataset.name + '(' : el.dataset.name);
    livePreview(); closePanels();
  }));
}
function closePanels() {
  Object.values(panels).forEach(p => $(p).classList.remove('open'));
  Object.keys(panels).forEach(t => $(t).classList.remove('active'));
}

$('clearHist').addEventListener('click', () => { state.history = []; saveAll(); renderHist(); });
$('clearDefs').addEventListener('click', () => { userDefs = {}; saveAll(); renderDefs(); flash('Toutes les définitions effacées', true); });

/* --- Persistance --- */
function saveAll() {
  try {
    localStorage.setItem('calcpro', JSON.stringify({
      history: state.history.slice(0, 200), defs: userDefs, ans: state.ans,
      angle: state.angle, mem: state.mem
    }));
  } catch (e) {}
}
(function load() {
  try {
    const data = JSON.parse(localStorage.getItem('calcpro') || '{}');
    if (data.history) state.history = data.history;
    if (data.defs) userDefs = data.defs;
    if (typeof data.ans === 'number') state.ans = data.ans;
    if (data.angle && data.angle in ANGLE) state.angle = data.angle;
    if (typeof data.mem === 'number') state.mem = data.mem;
  } catch (e) {}
})();

renderMode();
livePreview();
