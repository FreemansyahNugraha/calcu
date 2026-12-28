// Perhitungan: parsing, turunan, integral, limit, deret Taylor

const FN = [
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "sqrt",
  "cbrt",
  "exp",
  "log",
  "log10",
  "log2",
  "abs",
];
function parse(src) {
  if (!src.trim()) throw Error("Isi fungsi terlebih dahulu.");
  const s = src
    .replace(/\bln\b/g, "log")
    .replace(/π/g, "pi")
    .replace(/(\d),(\d)(?![^()]*\))/g, "$1.$2");
  const node = math.parse(s);
  node.traverse((n, path, par) => {
    if (n.isFunctionNode) {
      if (!FN.includes(n.fn.name))
        throw Error('Fungsi "' + n.fn.name + '" tidak dikenal.');
    } else if (n.isSymbolNode) {
      if (
        !(par && par.isFunctionNode && path === "fn") &&
        !["x", "e", "pi"].includes(n.name)
      )
        throw Error('Gunakan variabel x saja; "' + n.name + '" tidak dikenal.');
    } else if (!(n.isConstantNode || n.isOperatorNode || n.isParenthesisNode))
      throw Error("Bentuk ini tidak didukung.");
  });
  return node;
}
function compile(node) {
  const c = node.compile();
  return (x) => {
    try {
      const v = c.evaluate({ x });
      return typeof v === "number" ? v : NaN;
    } catch (e) {
      return NaN;
    }
  };
}
function num(s) {
  const t = String(s).trim().toLowerCase().replace(",", ".");
  if (/^\+?(inf|∞)$/.test(t)) return Infinity;
  if (/^-(inf|∞)$/.test(t)) return -Infinity;
  const v = math.evaluate(t.replace(/π/g, "pi"));
  if (typeof v !== "number" || Number.isNaN(v)) throw Error("Angka tidak valid: " + s);
  return v;
}
const fmt = (v) =>
  !isFinite(v)
    ? v > 0
      ? "∞"
      : v < 0
        ? "−∞"
        : "tidak terdefinisi"
    : String(Math.abs(v) < 1e-11 ? 0 : +v.toPrecision(10));
const simp = (n) => {
  try {
    return math.simplify(n);
  } catch (e) {
    return n;
  }
};
const deriv = (n) => math.derivative(n, "x");

/* langkah turunan: aturan yang dipakai di tiap simpul */
function steps(node) {
  const list = [],
    seen = new Set();
  const has = (n) => n.filter((m) => m.isSymbolNode && m.name === "x").length > 0;
  (function walk(n) {
    if (n.isParenthesisNode) return walk(n.content);
    if (!has(n) || n.isSymbolNode) return;
    let rule,
      kids = [];
    if (n.isOperatorNode) {
      const [u, v] = n.args;
      kids = n.args;
      if (n.fn === "add" || n.fn === "subtract")
        rule = "Aturan jumlah/selisih: (u ± v)′ = u′ ± v′";
      else if (n.fn === "multiply")
        rule =
          has(u) && has(v)
            ? "Aturan perkalian: (uv)′ = u′v + uv′"
            : "Aturan kelipatan konstanta: (cu)′ = cu′";
      else if (n.fn === "divide")
        rule = has(v)
          ? "Aturan pembagian: (u/v)′ = (u′v − uv′)/v²"
          : "Pembagian dengan konstanta: (u/c)′ = u′/c";
      else if (n.fn === "pow")
        rule = !has(v)
          ? "Aturan pangkat: (uⁿ)′ = n·uⁿ⁻¹·u′"
          : !has(u)
            ? "Eksponensial: (aᵘ)′ = aᵘ ln a · u′"
            : "Turunan logaritmik untuk uᵛ";
      else rule = "Tanda negatif: (−u)′ = −u′";
    } else if (n.isFunctionNode) {
      kids = n.args;
      rule =
        "Aturan rantai pada " +
        (n.fn.name === "log" ? "ln" : n.fn.name) +
        ": (g(u))′ = g′(u)·u′";
    } else return;
    kids.forEach(walk);
    const key = n.toString();
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ rule, expr: n, d: deriv(n) });
  })(node);
  return list;
}

/* kuadratur tanh-sinh: tahan terhadap singularitas di ujung */
function tanhsinh(f, a, b) {
  const mid = (a + b) / 2,
    h2 = (b - a) / 2;
  let prev = NaN,
    val = NaN,
    err = Infinity;
  for (let level = 1; level <= 9; level++) {
    const h = Math.pow(2, -level);
    let s = 0;
    for (let k = -Math.ceil(4 / h); k <= Math.ceil(4 / h); k++) {
      const t = k * h,
        u = (Math.PI / 2) * Math.sinh(t),
        c = Math.cosh(u);
      const w = ((Math.PI / 2) * Math.cosh(t)) / (c * c);
      const d = (h2 * Math.exp(-Math.abs(u))) / c; /* jarak ke ujung */
      const x = k < 0 ? a + d : k > 0 ? b - d : mid;
      if (x <= a || x >= b) continue;
      const y = f(x);
      if (!isFinite(y)) continue;
      s += w * y;
    }
    val = s * h * h2;
    err = Math.abs(val - prev);
    prev = val;
    if (level > 3 && err < 1e-11 * Math.max(1, Math.abs(val))) break;
  }
  return { val, err };
}
/* bagi dua selang bila belum konvergen (mis. ada sudut seperti pada |x|) */
function adaptive(f, a, b, depth) {
  const q = tanhsinh(f, a, b);
  if (depth >= 10 || q.err <= 1e-9 * Math.max(1, Math.abs(q.val))) return q;
  const m = a + (b - a) * 0.5,
    l = adaptive(f, a, m, depth + 1),
    r = adaptive(f, m, b, depth + 1);
  return { val: l.val + r.val, err: l.err + r.err };
}
function findSingular(f, a, b) {
  const N = 4000,
    h = (b - a) / N,
    out = [],
    y = [];
  for (let i = 0; i <= N; i++) y.push(Math.abs(f(a + i * h)));
  for (let i = 1; i < N; i++) {
    if (y[i] === Infinity) {
      out.push(a + i * h);
      continue;
    }
    if (y[i] > y[i - 1] && y[i] >= y[i + 1]) {
      let l = a + (i - 1) * h,
        r = a + (i + 1) * h;
      for (let k = 0; k < 100; k++) {
        const m = l + (r - l) / 3,
          n = r - (r - l) / 3;
        if (Math.abs(f(m)) < Math.abs(f(n))) l = m;
        else r = n;
      }
      const c = (l + r) / 2;
      if (!(Math.abs(f(c)) < 1e6 * Math.max(1, y[i - 1], y[i + 1]))) out.push(c);
    }
  }
  return out;
}
/* integral divergen bila h·|f(c±h)| tidak mengecil saat h→0 */
function diverges(f, c, dir) {
  const g = (h) => Math.abs(f(c + dir * h)) * h,
    p = g(1e-5),
    q = g(1e-8);
  return isFinite(q) && q > 1e-4 && q > 0.5 * p;
}
function integrate(f, a, b) {
  if (a === b) return { val: 0 };
  if (a > b) {
    const r = integrate(f, b, a);
    return r.div ? r : { ...r, val: -r.val };
  }
  if (!isFinite(a) || !isFinite(b)) {
    /* substitusi x = t/(1−t²) dan sejenisnya */
    let g, lo, hi;
    if (!isFinite(a) && !isFinite(b)) {
      g = (t) => (f(t / (1 - t * t)) * (1 + t * t)) / (1 - t * t) ** 2;
      lo = -1;
      hi = 1;
    } else if (!isFinite(b)) {
      g = (t) => f(a + t / (1 - t)) / (1 - t) ** 2;
      lo = 0;
      hi = 1;
    } else {
      g = (t) => f(b - (1 - t) / t) / (t * t);
      lo = 0;
      hi = 1;
    }
    const safe = (t) => {
      const v = g(t);
      return isFinite(v) ? v : NaN;
    };
    const r = tanhsinh(safe, lo, hi);
    const bad = r.err > 1e-5 * Math.max(1, Math.abs(r.val)) || Math.abs(r.val) > 1e8;
    return bad ? { div: true } : { val: r.val, err: r.err };
  }
  const sing = findSingular(f, a, b);
  const pts = [a, ...sing, b];
  let val = 0,
    err = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = pts[i],
      r = pts[i + 1];
    if (diverges(f, l, 1) || diverges(f, r, -1)) return { div: true };
    /* cek domain */
    for (let k = 1; k < 50; k++)
      if (
        Number.isNaN(f(l + ((r - l) * k) / 50)) &&
        Number.isNaN(f(l + ((r - l) * (k + 0.3)) / 50))
      )
        throw Error("Fungsi tidak terdefinisi pada sebagian selang integrasi.");
    const q = adaptive(f, l, r, 0);
    val += q.val;
    err += q.err;
  }
  return { val, err, sing };
}

function oneSide(f, c, dir) {
  const v = [];
  for (let k = 1; k <= (isFinite(c) ? 9 : 12); k++) {
    const x = isFinite(c) ? c + dir * Math.pow(10, -k) : Math.sign(c) * Math.pow(10, k);
    const y = f(x);
    if (!Number.isNaN(y)) v.push({ x, y });
  }
  if (v.length < 4) return { L: NaN, tab: v };
  const y = v.map((p) => p.y);
  let best = 1,
    bd = Infinity;
  for (let i = 1; i < y.length; i++) {
    const d = Math.abs(y[i] - y[i - 1]);
    if (d < bd) {
      bd = d;
      best = i;
    } else if (bd < 1e-4 && d > 10 * bd) break;
  } /* berhenti saat galat pembulatan membesar */
  const tail = y.slice(-4),
    mono = (s) => tail.every((t, i) => i === 0 || s * (t - tail[i - 1]) > 0);
  const last = y[y.length - 1];
  if (last === Infinity || last === -Infinity) return { L: last, tab: v };
  const d1 = Math.abs(tail[3] - tail[2]),
    d0 = Math.abs(tail[2] - tail[1]);
  if (Math.abs(last) > 5 && d1 >= d0 * 0.9 && d1 > 0.5 && (mono(1) || mono(-1)))
    return { L: Math.sign(last) * Infinity, tab: v };
  if (bd < 1e-4 * Math.max(1, Math.abs(y[best]))) {
    let L = y[best];
    const r = Math.round(L * 1e4) / 1e4;
    if (Math.abs(L - r) < 1e-6 * Math.max(1, Math.abs(L))) L = r;
    return { L, tab: v };
  }
  /* konvergen lambat menuju 0 */
  if (Math.abs(last) < 0.01 && Math.abs(last) < Math.abs(tail[0]) / 5)
    return { L: 0, tab: v };
  return { L: NaN, tab: v };
}

function taylor(node, a, n) {
  let d = node;
  const c = [];
  let fact = 1;
  for (let k = 0; k <= n; k++) {
    if (k > 0) {
      d = deriv(d);
      fact *= k;
    }
    const v = compile(d)(a);
    if (!isFinite(v))
      throw Error(
        "Turunan ke-" + k + " tidak terdefinisi di x = " + fmt(a) + ". Pilih pusat lain.",
      );
    c.push(Math.abs(v / fact) < 1e-12 ? 0 : v / fact);
  }
  return c;
}
function antiderivative(node) {
  try {
    const src = node.toString({ implicit: "show", parenthesis: "keep" });
    const r = nerdamer("integrate(" + src + ", x)");
    const text = r.toString();
    if (/integrate|defint/.test(text)) return null;
    const n = math.parse(text);
    const F = compile(n),
      f = compile(node);
    let ok = 0;
    for (const x of [0.137, 0.41, 0.73, 1.29, 2.17, -0.63, -1.8]) {
      const h = 1e-5,
        d = (F(x + h) - F(x - h)) / (2 * h),
        y = f(x);
      if (!isFinite(d) || !isFinite(y)) continue;
      if (Math.abs(d - y) > 1e-4 * Math.max(1, Math.abs(y))) return null;
      ok++;
    }
    return ok >= 2 ? { tex: r.toTeX().replace(/\\mathrm\{log\}/g, "\\ln "), F } : null;
  } catch (e) {
    return null;
  }
}
