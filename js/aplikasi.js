// Tampilan: form, hasil, grafik, dan rumus

const $ = (id) => document.getElementById(id);
const tex = (s, block) =>
  katex.renderToString(s, { throwOnError: false, displayMode: !!block });
const T = (n) =>
  n
    .toTex({ parenthesis: "auto", implicit: "hide" })
    .replace(/\\mathrm\{log\}|\\log(?![_a-z])/g, "\\ln ");
const ftex = (v) => (isFinite(v) ? fmt(v) : v > 0 ? "\\infty" : "-\\infty");
const res = (h) => '<div class="res">' + h + "</div>";
let mode = "der",
  curves = [],
  shade = null,
  view;
const defView = () => ({ x: 0, y: 0, w: 14 });
view = defView();

const THEME_KEY = "kalkulus-theme";

function applyTheme(theme, persist = false) {
  document.documentElement.dataset.theme = theme;
  const toggle = $("theme-toggle");
  const dark = theme === "dark";
  toggle.querySelector("span").textContent = dark ? "☀️" : "🌙";
  toggle.setAttribute("aria-label", dark ? "Aktifkan mode terang" : "Aktifkan mode gelap");
  toggle.setAttribute("aria-pressed", dark ? "true" : "false");
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
  }
  if (typeof draw === "function") draw();
}

function initTheme() {
  let theme = document.documentElement.dataset.theme;
  if (theme !== "light" && theme !== "dark") {
    theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  applyTheme(theme);
  $("theme-toggle").onclick = () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    const root = document.documentElement;
    const toggle = $("theme-toggle").getBoundingClientRect();
    root.style.setProperty("--theme-origin-x", toggle.left + toggle.width / 2 + "px");
    root.style.setProperty("--theme-origin-y", toggle.top + toggle.height / 2 + "px");
    const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (document.startViewTransition && !prefersReducedMotion)
      document.startViewTransition(() => applyTheme(nextTheme, true));
    else applyTheme(nextTheme, true);
  };
  matchMedia("(prefers-color-scheme: dark)").onchange = (event) => {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (_) {}
    if (!saved) applyTheme(event.matches ? "dark" : "light");
  };
}

function compute() {
  const out = $("out");
  curves = [];
  shade = null;
  try {
    const node = parse($("f").value),
      f = compile(node);
    curves.push({ f, label: "f(x)", c: "--acc" });
    let h = tex("f(x) = " + T(node), true);
    if (mode === "der") {
      const k = +$("ord").value;
      let d = node;
      for (let i = 0; i < k; i++) d = deriv(d);
      d = simp(d);
      const g = compile(d);
      const name = k < 4 ? "f" + "'".repeat(k) : "f^{(4)}";
      h += res(tex(name + "(x) = " + T(d), true));
      curves.push({
        f: g,
        label: k < 4 ? "f" + "′".repeat(k) + "(x)" : "f⁽⁴⁾(x)",
        c: "--c2",
      });
      if ($("x0").value.trim()) {
        const x = num($("x0").value),
          y = g(x);
        h +=
          "<p>" +
          tex(
            name +
              "(" +
              ftex(x) +
              ") \\approx " +
              (isFinite(y) ? fmt(y) : "\\text{tidak terdefinisi}"),
          ) +
          "</p>";
        const m = compile(deriv(node))(x),
          y0 = f(x);
        if (k === 1 && isFinite(m) && isFinite(y0)) {
          h +=
            "<p>Garis singgung di x = " +
            fmt(x) +
            ": " +
            tex(
              "y = " +
                fmt(m) +
                "x " +
                (y0 - m * x < 0 ? "- " : "+ ") +
                fmt(Math.abs(y0 - m * x)),
            ) +
            "</p>";
          curves.push({
            f: (t) => y0 + m * (t - x),
            label: "garis singgung",
            c: "--mute",
            dash: true,
          });
        }
      }
      const st = steps(node);
      h +=
        "<h2>Langkah turunan pertama</h2><ol>" +
        (st.length
          ? st
              .map(
                (s) =>
                  "<li>" +
                  s.rule +
                  "<br>" +
                  tex("\\frac{d}{dx}\\left[" + T(s.expr) + "\\right] = " + T(s.d)) +
                  "</li>",
              )
              .join("")
          : "<li>Turunan konstanta adalah 0, dan turunan x adalah 1.</li>") +
        "</ol>";
    } else if (mode === "int") {
      const F = antiderivative(node);
      h += F
        ? res(tex("\\int f(x)\\,dx = " + F.tex + " + C", true))
        : res(
            "Antiturunan dalam bentuk elementer tidak berhasil ditemukan. Nilai integral tentu tetap dihitung secara numerik.",
          );
      if ($("a").value.trim() && $("b").value.trim()) {
        const a = num($("a").value),
          b = num($("b").value),
          r = integrate(f, a, b);
        const head = "\\int_{" + ftex(a) + "}^{" + ftex(b) + "} f(x)\\,dx";
        if (r.div)
          h += res(
            '<b class="err">Integral tampak divergen</b> (atau konvergen terlalu lambat untuk dihitung).',
          );
        else {
          h += res(tex(head + " \\approx " + fmt(r.val), true));
          if (r.err > 1e-6 * Math.max(1, Math.abs(r.val)))
            h +=
              '<p class="err">Ketelitian rendah pada hasil ini, perkiraan galat ' +
              r.err.toExponential(1) +
              ".</p>";
          if (isFinite(a) && isFinite(b) && a !== b) {
            h +=
              "<p>Nilai rata-rata fungsi pada selang: " + fmt(r.val / (b - a)) + "</p>";
            const A = integrate((x) => Math.abs(f(x)), Math.min(a, b), Math.max(a, b));
            if (!A.div) h += "<p>Luas antara kurva dan sumbu x: " + fmt(A.val) + "</p>";
          }
          shade = [Math.min(a, b), Math.max(a, b)];
        }
      }
      if (F) curves.push({ f: F.F, label: "F(x), C = 0", c: "--c2" });
    } else if (mode === "lim") {
      const c = num($("c").value),
        side = $("side").value;
      const R = isFinite(c) && side !== "l" ? oneSide(f, c, 1) : null;
      const Lf = isFinite(c) && side !== "r" ? oneSide(f, c, -1) : null;
      const inf = isFinite(c) ? null : oneSide(f, c, 0);
      const show = (v) => (Number.isNaN(v) ? "\\text{tidak ada}" : ftex(v));
      let L;
      if (inf) L = inf.L;
      else if (side === "r") L = R.L;
      else if (side === "l") L = Lf.L;
      else
        L =
          R.L === Lf.L || Math.abs(R.L - Lf.L) < 1e-4 * Math.max(1, Math.abs(R.L))
            ? R.L
            : NaN;
      h += res(
        tex(
          "\\lim_{x\\to " +
            ftex(c) +
            (side === "r" && isFinite(c)
              ? "^+"
              : side === "l" && isFinite(c)
                ? "^-"
                : "") +
            "} f(x) \\approx " +
            show(L),
          true,
        ),
      );
      if (side === "both" && isFinite(c))
        h +=
          "<p>Limit kiri: " +
          tex(show(Lf.L)) +
          " &nbsp; Limit kanan: " +
          tex(show(R.L)) +
          "</p>";
      h +=
        '<p class="mute">Limit diperkirakan secara numerik; hasilnya bukan bukti analitis.</p>';
      const tab = (t, o) =>
        o
          ? "<p><b>" +
            t +
            "</b><br>" +
            o.tab
              .slice(0, 7)
              .map((p) => "x = " + +p.x.toPrecision(10) + " → " + fmt(p.y))
              .join("<br>") +
            "</p>"
          : "";
      h += tab("Dari kiri", Lf) + tab("Dari kanan", R) + tab("Menuju tak hingga", inf);
      if (isFinite(c)) view = { x: c, y: isFinite(L) ? L : 0, w: 14 };
    } else {
      const a = num($("t0").value),
        n = Math.min(8, Math.max(1, Math.round(+$("n").value) || 5));
      if (!isFinite(a)) throw Error("Pusat deret harus berhingga.");
      const c = taylor(node, a, n);
      const base = a === 0 ? "x" : "(x " + (a < 0 ? "+ " : "- ") + fmt(Math.abs(a)) + ")";
      let terms = "";
      c.forEach((v, k) => {
        if (!v) return;
        const m = Math.abs(v);
        const q = math.fraction(m),
          co =
            Number(q.d) <= 40320 && Math.abs(Number(q.n) / Number(q.d) - m) < 1e-12 * m
              ? Number(q.d) === 1
                ? String(q.n)
                : "\\frac{" + q.n + "}{" + q.d + "}"
              : fmt(m);
        const p = k === 0 ? "" : base + (k > 1 ? "^{" + k + "}" : "");
        terms += (v < 0 ? " - " : terms ? " + " : "") + (co === "1" && p ? "" : co) + p;
      });
      h += res(tex("P_{" + n + "}(x) = " + (terms || "0"), true));
      h +=
        '<p class="mute">Bandingkan kedua kurva: hampiran paling akurat di dekat x = ' +
        fmt(a) +
        ".</p>";
      curves.push({
        f: (x) => c.reduce((s, v, k) => s + v * Math.pow(x - a, k), 0),
        label: "Polinom Taylor",
        c: "--c2",
      });
    }
    out.innerHTML = h;
  } catch (e) {
    out.innerHTML = '<p class="err"></p>';
    out.firstChild.textContent = "Tidak bisa dihitung: " + e.message;
    curves = [];
  }
  draw();
}

function draw() {
  const cv = $("cv"),
    W = cv.clientWidth,
    H = cv.clientHeight,
    r = devicePixelRatio || 1;
  if (!W) return;
  cv.width = W * r;
  cv.height = H * r;
  const g = cv.getContext("2d");
  g.scale(r, r);
  const col = (n) => getComputedStyle(document.documentElement).getPropertyValue(n);
  const s = W / view.w,
    X = (x) => W / 2 + (x - view.x) * s,
    Y = (y) => H / 2 - (y - view.y) * s,
    inv = (px) => view.x + (px - W / 2) / s;
  const raw = view.w / 8,
    p = Math.pow(10, Math.floor(Math.log10(raw))),
    st = raw / p < 2 ? p : raw / p < 5 ? 2 * p : 5 * p;
  g.font = "11px system-ui";
  g.lineWidth = 1;
  g.fillStyle = col("--mute");
  const line = (x1, y1, x2, y2, c) => {
    g.strokeStyle = c;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  };
  for (let k = Math.ceil(inv(0) / st); k * st <= inv(W); k++) {
    const v = k * st;
    line(X(v), 0, X(v), H, col("--line"));
    g.fillText(+v.toPrecision(6), X(v) + 3, Math.min(H - 4, Math.max(12, Y(0) + 12)));
  }
  const top = view.y + H / 2 / s,
    bot = view.y - H / 2 / s;
  for (let k = Math.ceil(bot / st); k * st <= top; k++) {
    const v = k * st;
    line(0, Y(v), W, Y(v), col("--line"));
    if (k)
      g.fillText(+v.toPrecision(6), Math.min(W - 34, Math.max(3, X(0) + 4)), Y(v) - 3);
  }
  line(0, Y(0), W, Y(0), col("--mute"));
  line(X(0), 0, X(0), H, col("--mute"));
  if (shade && curves[0]) {
    g.fillStyle = col("--acc");
    g.globalAlpha = 0.2;
    for (let px = Math.max(0, X(shade[0])); px < Math.min(W, X(shade[1])); px++) {
      const y = curves[0].f(inv(px));
      if (isFinite(y)) g.fillRect(px, Math.min(Y(0), Y(y)), 1, Math.abs(Y(y) - Y(0)));
    }
    g.globalAlpha = 1;
  }
  for (const c of curves) {
    g.strokeStyle = col(c.c);
    g.lineWidth = 2.2;
    g.setLineDash(c.dash ? [6, 5] : []);
    g.beginPath();
    let pen = false,
      last = 0;
    for (let px = 0; px <= W; px++) {
      const y = c.f(inv(px)),
        py = Y(y);
      if (!isFinite(y) || Math.abs(py) > 1e5) {
        pen = false;
        continue;
      }
      if (pen && Math.abs(py - last) > H) pen = false;
      pen ? g.lineTo(px, py) : g.moveTo(px, py);
      pen = true;
      last = py;
    }
    g.stroke();
  }
  g.setLineDash([]);
  $("legend").innerHTML = curves
    .map((c) => '<span><i style="background:var(' + c.c + ')"></i>' + c.label + "</span>")
    .join("");
}

const RUMUS = [
  [
    "Limit",
    [
      "\\lim_{x\\to0}\\frac{\\sin x}{x}=1",
      "\\lim_{x\\to0}\\frac{e^x-1}{x}=1",
      "\\lim_{x\\to\\infty}\\left(1+\\frac1x\\right)^x=e",
      "\\text{L'Hôpital }(\\tfrac00,\\tfrac\\infty\\infty):\\ \\lim\\frac{f}{g}=\\lim\\frac{f'}{g'}",
    ],
  ],
  [
    "Turunan",
    [
      "f'(x)=\\lim_{h\\to0}\\frac{f(x+h)-f(x)}{h}",
      "(x^n)'=nx^{n-1}",
      "(e^x)'=e^x,\\quad(\\ln x)'=\\frac1x",
      "(\\sin x)'=\\cos x,\\quad(\\cos x)'=-\\sin x",
      "(\\tan x)'=\\sec^2x",
      "(\\arctan x)'=\\frac{1}{1+x^2}",
      "(uv)'=u'v+uv'",
      "\\left(\\frac uv\\right)'=\\frac{u'v-uv'}{v^2}",
      "(f(g(x)))'=f'(g(x))\\,g'(x)",
    ],
  ],
  [
    "Integral",
    [
      "\\int x^n dx=\\frac{x^{n+1}}{n+1}+C\\ (n\\ne-1)",
      "\\int\\frac{dx}{x}=\\ln|x|+C",
      "\\int e^x dx=e^x+C",
      "\\int\\sin x\\,dx=-\\cos x+C",
      "\\int\\cos x\\,dx=\\sin x+C",
      "\\int\\frac{dx}{1+x^2}=\\arctan x+C",
      "\\int u\\,dv=uv-\\int v\\,du",
      "\\int f(g(x))g'(x)\\,dx=\\int f(u)\\,du",
      "\\int_a^b f(x)\\,dx=F(b)-F(a)",
    ],
  ],
  [
    "Aplikasi",
    [
      "\\text{Luas}=\\int_a^b|f(x)-g(x)|\\,dx",
      "V=\\pi\\int_a^b f(x)^2\\,dx",
      "\\text{Panjang busur}=\\int_a^b\\sqrt{1+f'(x)^2}\\,dx",
      "\\text{Titik kritis: }f'(x)=0",
      "f''>0\\Rightarrow\\text{minimum lokal}",
    ],
  ],
  [
    "Deret",
    [
      "f(x)=\\sum_{k=0}^{\\infty}\\frac{f^{(k)}(a)}{k!}(x-a)^k",
      "e^x=\\sum\\frac{x^k}{k!}",
      "\\sin x=x-\\frac{x^3}{3!}+\\frac{x^5}{5!}-\\cdots",
      "\\frac1{1-x}=\\sum x^k\\ (|x|<1)",
    ],
  ],
];

function setMode(m) {
  mode = m;
  const descriptions = {
    der: "Temukan turunan, evaluasi di suatu titik, dan amati garis singgung.",
    int: "Hitung antiturunan atau nilai integral tentu beserta luasnya.",
    lim: "Perkirakan nilai limit dari kiri, kanan, atau menuju tak hingga.",
    tay: "Bangun polinom Taylor dan bandingkan hampiran dengan fungsi.",
    rumus: "Jelajahi ringkasan rumus penting dalam kalkulus.",
  };
  for (const b of $("tabs").querySelectorAll("[data-m]"))
    b.setAttribute("aria-pressed", b.dataset.m === m ? "true" : "false");
  $("mode-note").textContent = descriptions[m];
  const r = m === "rumus";
  $("rumus").hidden = !r;
  ["calc", "hasil", "graf"].forEach((i) => ($(i).hidden = r));
  if (r) return;
  document
    .querySelectorAll("[data-for]")
    .forEach((d) => (d.hidden = d.dataset.for !== m));
  view = defView();
  compute();
}
function start() {
  initTheme();
  $("rumus").innerHTML = RUMUS.map(
    ([t, l]) =>
      '<div class="card"><h2>' +
      t +
      "</h2>" +
      l.map((s) => '<div style="overflow-x:auto">' + tex(s, true) + "</div>").join("") +
      "</div>",
  ).join("");
  for (const ex of [
    "x^2 * sin(x)",
    "sin(x)/x",
    "exp(-x^2)",
    "ln(x)",
    "1/(1+x^2)",
    "x^3 - 3x",
  ]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = ex;
    b.onclick = () => {
      $("f").value = ex;
      compute();
    };
    $("chips").append(b);
  }
  $("tabs").onclick = (e) => {
    const button = e.target.closest("[data-m]");
    if (button) setMode(button.dataset.m);
  };
  $("tabs").onkeydown = (e) => {
    const buttons = Array.from($("tabs").querySelectorAll("[data-m]"));
    const index = buttons.indexOf(document.activeElement);
    if (index < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? buttons.length - 1
          : (index + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length;
    buttons[next].focus();
    setMode(buttons[next].dataset.m);
  };
  $("form").onsubmit = (e) => {
    e.preventDefault();
    view = defView();
    compute();
  };
  const cv = $("cv");
  let drag = null;
  cv.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY];
    cv.setPointerCapture(e.pointerId);
  };
  cv.onpointermove = (e) => {
    if (!drag) return;
    const s = cv.clientWidth / view.w;
    view.x -= (e.clientX - drag[0]) / s;
    view.y += (e.clientY - drag[1]) / s;
    drag = [e.clientX, e.clientY];
    draw();
  };
  cv.onpointerup = cv.onpointercancel = () => (drag = null);
  $("zin").onclick = () => {
    view.w /= 1.5;
    draw();
  };
  $("zout").onclick = () => {
    view.w *= 1.5;
    draw();
  };
  $("zr").onclick = () => {
    view = defView();
    draw();
  };
  addEventListener("resize", draw);
  setMode("der");
}
if (window.math && window.katex && window.nerdamer) start();
else
  $("out").textContent =
    "Pustaka matematika gagal dimuat. Periksa koneksi internet lalu muat ulang.";
