const fr = ["===", "!==", ">=", "<=", "==", "!=", "&&", "||", ">", "<", "!"];
function pr(t, e) {
  const n = [];
  let r = 0;
  for (; r < t.length; ) {
    const o = t[r];
    if (o === " " || o === "	" || o === `
`) {
      r += 1;
      continue;
    }
    if (o === "(" || o === ")") {
      n.push({ kind: "paren", value: o }), r += 1;
      continue;
    }
    if (o === '"' || o === "'") {
      const u = t.indexOf(o, r + 1);
      if (u < 0) throw new Error("字符串未闭合");
      n.push({ kind: "value", value: t.slice(r + 1, u) }), r = u + 1;
      continue;
    }
    const i = fr.find((u) => t.startsWith(u, r));
    if (i) {
      n.push({ kind: "op", value: i }), r += i.length;
      continue;
    }
    const a = t.slice(r), s = /^-?\d+(?:\.\d+)?/.exec(a);
    if (s) {
      n.push({ kind: "value", value: Number(s[0]) }), r += s[0].length;
      continue;
    }
    const l = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/.exec(a);
    if (!l) throw new Error(`无法解析：${a.slice(0, 12)}`);
    const c = l[0];
    c === "true" ? n.push({ kind: "value", value: !0 }) : c === "false" ? n.push({ kind: "value", value: !1 }) : c === "null" ? n.push({ kind: "value", value: null }) : c === "undefined" ? n.push({ kind: "value", value: void 0 }) : n.push({ kind: "value", value: vr(e, c) }), r += c.length;
  }
  return n;
}
function vr(t, e) {
  let n = t;
  for (const r of e.split(".")) {
    if (n === null || typeof n != "object") return;
    n = n[r];
  }
  return n;
}
function mr(t, e, n) {
  switch (e) {
    case "===":
      return t === n;
    case "!==":
      return t !== n;
    case "==":
      return t == n;
    case "!=":
      return t != n;
    case ">":
      return Number(t) > Number(n);
    case "<":
      return Number(t) < Number(n);
    case ">=":
      return Number(t) >= Number(n);
    case "<=":
      return Number(t) <= Number(n);
    default:
      return !1;
  }
}
function hr(t, e = {}) {
  try {
    const n = pr(t, e);
    let r = 0;
    const o = () => n[r], i = () => n[r++], a = () => {
      const f = i();
      if (!f) throw new Error("表达式不完整");
      if (f.kind === "paren" && f.value === "(") {
        const v = c(), y = i();
        if (!y || y.kind !== "paren" || y.value !== ")") throw new Error("括号未闭合");
        return v;
      }
      if (f.kind !== "value") throw new Error(`意外的符号：${String(f.value)}`);
      const p = o();
      if (p && p.kind === "op" && !["&&", "||", "!"].includes(p.value)) {
        i();
        const v = i();
        if (!v || v.kind !== "value") throw new Error("比较缺少右值");
        return mr(f.value, p.value, v.value);
      }
      return !!f.value;
    }, s = () => {
      const f = o();
      return f && f.kind === "op" && f.value === "!" ? (i(), !s()) : a();
    }, l = () => {
      let f = s();
      for (; ; ) {
        const p = o();
        if (!p || p.kind !== "op" || p.value !== "&&") return f;
        i();
        const v = s();
        f = f && v;
      }
    }, c = () => {
      let f = l();
      for (; ; ) {
        const p = o();
        if (!p || p.kind !== "op" || p.value !== "||") return f;
        i();
        const v = l();
        f = f || v;
      }
    }, u = c();
    if (r !== n.length) throw new Error("表达式存在多余内容");
    return u;
  } catch {
    return !1;
  }
}
function gr(t, e = {}) {
  if (!t || !t.length) return null;
  for (const n of t)
    if (!n.when || hr(n.when, e)) return n;
  return null;
}
const wr = 1800 * 1e3;
function yr() {
  const t = /* @__PURE__ */ new Map();
  return {
    getItem: (e) => {
      var n;
      return (n = t.get(e)) != null ? n : null;
    },
    setItem: (e, n) => {
      t.set(e, n);
    },
    removeItem: (e) => {
      t.delete(e);
    }
  };
}
function br(t) {
  if (t) return t;
  try {
    if (typeof window != "undefined" && window.sessionStorage) return window.sessionStorage;
  } catch {
  }
  return yr();
}
function xr(t = {}) {
  var o, i;
  const e = br(t.storage), n = (o = t.key) != null ? o : "taplu:continue", r = (i = t.windowMs) != null ? i : wr;
  return {
    read(a = Date.now()) {
      try {
        const s = e.getItem(n);
        if (!s) return null;
        const l = JSON.parse(s);
        if (!l || typeof l.flowKey != "string") return null;
        const c = typeof l.at == "number" ? l.at : 0;
        return r > 0 && a - c > r ? (e.removeItem(n), null) : { flowKey: l.flowKey, route: l.route, carry: l.carry, at: c };
      } catch {
        return null;
      }
    },
    write(a) {
      try {
        e.setItem(n, JSON.stringify(a));
      } catch {
      }
    },
    clear() {
      try {
        e.removeItem(n);
      } catch {
      }
    }
  };
}
function Et(t) {
  const e = t.indexOf("?"), n = e >= 0 ? t.slice(0, e) : t, r = n.indexOf("#"), o = r >= 0 ? n.slice(0, r) : n;
  return o.length > 1 ? o.replace(/\/+$/, "") : o;
}
function Xt(t, e) {
  if (!t) return !0;
  const n = t.trim();
  return n ? n.endsWith("*") ? Et(e).startsWith(Et(n.slice(0, -1))) : Et(n) === Et(e) : !0;
}
const Be = 50, _r = 6e3, Pt = (t) => (t != null ? t : "").replace(/\s+/g, " ").trim();
function kr(t) {
  var n;
  let e = "";
  for (const r of Array.from(t.childNodes))
    r.nodeType === 3 && (e += (n = r.nodeValue) != null ? n : "");
  return Pt(e);
}
function Er(t) {
  return typeof CSS != "undefined" && typeof CSS.escape == "function" ? CSS.escape(t) : t.replace(/[^\w-]/g, (e) => `\\${e}`);
}
function Sr(t, e) {
  if (!e) return null;
  try {
    return t.querySelector(e);
  } catch {
    return null;
  }
}
function yt(t, e) {
  if (!e) return [];
  try {
    return Array.from(t.querySelectorAll(e));
  } catch {
    return [];
  }
}
function rn(t, e) {
  var r;
  const n = t.scope && (r = Sr(e, t.scope)) != null ? r : e;
  switch (t.kind) {
    case "attr":
      return yt(n, `[${t.expr}]`);
    case "id":
      return yt(n, `#${Er(t.expr)}`);
    case "name":
      return yt(n, `[name="${t.expr.replace(/"/g, '\\"')}"]`);
    case "text": {
      const o = Pt(t.expr);
      if (!o) return [];
      const i = yt(n, "*"), a = Math.min(i.length, _r), s = [], l = [];
      for (let c = 0; c < a; c += 1) {
        const u = i[c];
        if (!u) continue;
        const f = kr(u);
        f && (f === o ? s.push(u) : f.includes(o) && l.push({ element: u, length: f.length }));
      }
      return l.sort((c, u) => c.length - u.length), s.length > 0 ? s : l.map((c) => c.element);
    }
    case "path":
    case "css":
    default:
      return yt(n, t.expr);
  }
}
function Cr(t, e) {
  return e ? !(e.tag && t.tagName.toLowerCase() !== e.tag.toLowerCase() || e.textIncludes && !Pt(t.textContent).includes(Pt(e.textIncludes))) : !0;
}
function Lr(t) {
  var r;
  if (!t.isConnected) return !1;
  const e = (r = t.ownerDocument) == null ? void 0 : r.defaultView;
  if (!e) return !0;
  const n = e.getComputedStyle(t);
  return !(n.display === "none" || n.visibility === "hidden");
}
function St(t) {
  return `${t.kind}:${t.expr}${t.scope ? ` (scope ${t.scope})` : ""}`;
}
function Ar(t) {
  return t.map((e, n) => ({ selector: e, index: n })).sort((e, n) => {
    var o, i;
    const r = ((o = n.selector.weight) != null ? o : Be) - ((i = e.selector.weight) != null ? i : Be);
    return r !== 0 ? r : e.index - n.index;
  }).map((e) => e.selector);
}
function $r(t, e) {
  if (!t.match) return !0;
  const { min: n, max: r } = t.match;
  return n === void 0 && r === void 0 ? !0 : !(n !== void 0 && e < n || r !== void 0 && e > r);
}
function Tt(t, e = {}) {
  var o, i, a, s, l;
  const n = (o = e.root) != null ? o : document, r = [];
  for (const c of Ar((i = t.candidates) != null ? i : [])) {
    r.push(St(c));
    const u = rn(c, n);
    if (u.length === 0) {
      (a = e.onDebug) == null || a.call(e, `未命中 ${St(c)}`);
      continue;
    }
    if (!$r(t, u.length)) {
      (s = e.onDebug) == null || s.call(e, `命中 ${u.length} 个，超出 match 约定 ${St(c)}`);
      continue;
    }
    const f = u.find(
      (p) => Lr(p) && Cr(p, t.expect)
    );
    if (!f) {
      (l = e.onDebug) == null || l.call(e, `命中但不符合 expect 或不可见 ${St(c)}`);
      continue;
    }
    return { element: f, hitLevel: r.length - 1, triedSelectors: r };
  }
  return { element: null, hitLevel: -1, triedSelectors: r };
}
function Ir(t, e = {}) {
  var i, a;
  const n = (i = e.timeoutMs) != null ? i : 0, r = (a = e.intervalMs) != null ? a : 200, o = Tt(t, e);
  return o.element || n <= 0 ? Promise.resolve(o) : new Promise((s) => {
    var y;
    const l = Date.now();
    let c, u;
    const f = (h) => {
      c !== void 0 && clearTimeout(c), u == null || u.disconnect(), s(h);
    }, p = () => {
      const h = Tt(t, e);
      if (h.element) {
        f(h);
        return;
      }
      if (Date.now() - l >= n) {
        f(h);
        return;
      }
      c = setTimeout(p, r);
    }, v = (y = e.root) != null ? y : document;
    if (typeof MutationObserver != "undefined" && v) {
      u = new MutationObserver(() => {
        const h = Tt(t, e);
        h.element && f(h);
      });
      try {
        u.observe(v, { childList: !0, subtree: !0 });
      } catch {
      }
    }
    p();
  });
}
const Ne = 500;
function Mr(t = {}) {
  var i, a;
  const e = /* @__PURE__ */ new Map(), n = /* @__PURE__ */ new Map(), r = [], o = [];
  for (const s of (i = t.flows) != null ? i : []) e.set(s.key, s);
  for (const s of (a = t.progress) != null ? a : []) n.set(s.flowKey, s);
  return {
    misses: r,
    hits: o,
    addFlow(s) {
      e.set(s.key, s);
    },
    loadFlow(s) {
      var l;
      return (l = e.get(s)) != null ? l : null;
    },
    getProgress(s) {
      var l;
      return (l = n.get(s)) != null ? l : null;
    },
    saveProgress(s) {
      n.set(s.flowKey, s);
    },
    reportMiss(s) {
      var l;
      r.push(s), r.length > Ne && r.shift(), (l = t.onMiss) == null || l.call(t, s);
    },
    reportHit(s) {
      var l;
      o.push(s), o.length > Ne && o.shift(), (l = t.onHit) == null || l.call(t, s);
    }
  };
}
const Tr = 3e3, Re = {
  click: ["click"],
  input: ["input"],
  change: ["change"],
  navigate: ["popstate", "hashchange"]
};
function Pr(t = {}) {
  var pt, vt, mt, ht;
  const e = (pt = t.store) != null ? pt : Mr(), n = (vt = t.renderer) != null ? vt : null, r = /* @__PURE__ */ new Set(), o = /* @__PURE__ */ new Map(), i = (mt = t.continuation) != null ? mt : xr({ windowMs: t.continueWindowMs });
  let a = null, s = 0, l = !1, c = [], u = { ...(ht = t.context) != null ? ht : {} }, f = null, p = 0;
  const v = 500, y = () => {
    var d, w;
    return (w = (d = t.router) == null ? void 0 : d.getRoute()) != null ? w : "";
  }, h = t.debug === !0, g = (d) => {
    h && console.info(`[TapLu] ${d}`);
  };
  function S(d) {
    for (const k of r)
      try {
        k(d);
      } catch (R) {
        console.error("[TapLu] 监听器执行出错", R);
      }
    const w = o.get(d.type);
    if (!w) return;
    const b = B(d);
    for (const k of w)
      try {
        k(...b);
      } catch (R) {
        console.error("[TapLu] 监听器执行出错", R);
      }
  }
  function I(d, w) {
    var R;
    if (typeof d == "function") {
      const H = d;
      return r.add(H), () => {
        r.delete(H);
      };
    }
    if (typeof d != "string" || typeof w != "function") return () => {
    };
    const b = w, k = (R = o.get(d)) != null ? R : /* @__PURE__ */ new Set();
    return k.add(b), o.set(d, k), () => {
      k.delete(b), k.size === 0 && o.delete(d);
    };
  }
  function M(d, w) {
    if (typeof d != "string" || typeof w != "function") return;
    const b = o.get(d);
    b && (b.delete(w), b.size === 0 && o.delete(d));
  }
  function B(d) {
    switch (d.type) {
      case "change":
        return [d.state];
      case "step":
        return [d.state, d.resolved];
      case "miss":
        return [d.report];
      case "hit":
        return [d.report];
      case "end":
        return [{ flowKey: d.flowKey, reason: d.reason }];
      case "error":
        return [d.error, {}];
      default:
        return [];
    }
  }
  function m(d) {
    var b;
    const w = d instanceof Error ? d : new Error(String(d));
    (b = t.onError) == null || b.call(t, w), S({ type: "error", error: w });
  }
  function x() {
    var w, b;
    const d = a && a.steps[s] ? a.steps[s] : null;
    return {
      active: l,
      flowKey: (w = a == null ? void 0 : a.key) != null ? w : null,
      stepIndex: s,
      total: (b = a == null ? void 0 : a.steps.length) != null ? b : 0,
      step: d,
      canPrev: l && s > 0,
      canNext: l && !!a && s < a.steps.length - 1
    };
  }
  function _() {
    for (const d of c)
      try {
        d();
      } catch (w) {
        g(`清理失败：${String(w)}`);
      }
    c = [];
  }
  function $(d) {
    if (!a) return;
    const w = {
      flowKey: a.key,
      flowVersion: a.version,
      stepIndex: s,
      status: d,
      updatedAt: Date.now()
    };
    try {
      e.saveProgress(w);
    } catch (b) {
      m(b);
    }
  }
  function T(d, w) {
    var k, R, H, P, j;
    if (!a) return;
    const b = {
      flowKey: a.key,
      stepVersion: a.version,
      stepId: d.step.id,
      route: (R = (k = t.router) == null ? void 0 : k.getRoute()) != null ? R : "",
      triedSelectors: d.triedSelectors,
      hitLevel: d.hitLevel,
      snapshot: (H = d.step.target) == null ? void 0 : H.snapshot,
      at: Date.now()
    };
    (P = t.onMiss) == null || P.call(t, b), S({ type: "miss", report: b });
    try {
      (j = e.reportMiss) == null || j.call(e, b);
    } catch (ot) {
      m(ot);
    }
    g(`锚点未命中：${d.step.id}（${w}）`);
  }
  function N(d) {
    var b, k, R, H, P;
    if (!a) return;
    const w = {
      flowKey: a.key,
      flowVersion: a.version,
      stepId: d.step.id,
      route: (k = (b = t.router) == null ? void 0 : b.getRoute()) != null ? k : "",
      hitLevel: d.hitLevel,
      candidateCount: (H = (R = d.step.target) == null ? void 0 : R.candidates.length) != null ? H : 0,
      at: Date.now()
    };
    S({ type: "hit", report: w });
    try {
      (P = e.reportHit) == null || P.call(e, w);
    } catch (j) {
      m(j);
    }
  }
  function L(d) {
    var R;
    const w = a, b = (R = w == null ? void 0 : w.key) != null ? R : "";
    l = !1, _(), n == null || n.hide(), $(d === "done" ? "done" : d === "skipped" ? "skipped" : "started"), S({ type: "end", flowKey: b, reason: d }), S({ type: "change", state: x() });
    const k = f;
    f = null, d === "done" && w && E(k ? { ...w, next: [k] } : w);
  }
  function E(d) {
    var R;
    const b = ((R = d.next) != null ? R : [])[0];
    if (!b) return;
    const k = y();
    if (!b.route || Xt(b.route, k)) {
      g(`本页继续 ${b.flowKey}`), z(b.flowKey);
      return;
    }
    i.write({
      flowKey: b.flowKey,
      route: b.route,
      carry: b.carryState === !0 ? d.meta : void 0,
      at: Date.now()
    }), g(`已写入续播便签：${b.flowKey}（等待路由 ${b.route}）`);
  }
  async function D(d) {
    var w;
    try {
      const b = await e.loadFlow(d);
      if (((w = b == null ? void 0 : b.start) == null ? void 0 : w.once) === !1) return !1;
      const k = await e.getProgress(d);
      return (k == null ? void 0 : k.status) === "done" || (k == null ? void 0 : k.status) === "skipped";
    } catch (b) {
      return m(b), !1;
    }
  }
  async function z(d) {
    try {
      const w = await e.loadFlow(d);
      return w ? Y(w) : (m(new Error(`未找到引导流程 ${d}`)), !1);
    } catch (w) {
      return m(w), !1;
    }
  }
  function C(d, w) {
    var Ie, Me, Te;
    const b = d.advance;
    if (!b || b.mode !== "action" || !b.action) return;
    const k = b.action, R = (Ie = k.timeoutMs) != null ? Ie : 2e4, H = k.event === "navigate" ? (Me = Re.navigate) != null ? Me : [] : (Te = Re[k.event]) != null ? Te : [], P = [];
    if (k.event === "navigate")
      P.push(window);
    else {
      const X = k.target && k.target !== "@self" ? k.target : null, G = X ? Tt({ candidates: [{ kind: "css", expr: X }] }, { root: t.root }).element : w.element;
      G && P.push(G);
    }
    let j, ot = !1, gt = !1;
    const it = () => {
      gt = !0, j !== void 0 && clearTimeout(j), j = void 0;
      for (const X of P)
        for (const G of H) X.removeEventListener(G, wt);
    };
    function wt() {
      gt || (it(), g(`步骤 ${d.id} 收到用户操作，进入下一步`), F());
    }
    const $e = () => {
      j = setTimeout(() => {
        var G, Pe;
        const X = (G = k.onTimeout) != null ? G : "skip";
        if (X === "hint" && !ot) {
          ot = !0, (Pe = n == null ? void 0 : n.nudge) == null || Pe.call(n, "请先点击高亮的锚点区域"), $e();
          return;
        }
        if (it(), X === "abort") {
          L("error");
          return;
        }
        K();
      }, R);
    };
    for (const X of P)
      for (const G of H) X.addEventListener(G, wt);
    $e(), c.push(it);
  }
  function A(d) {
    var H;
    if (!a || !l) return;
    if (p += 1, p > v) {
      m(new Error(`步骤切换次数超过 ${v}，疑似分支互相跳转`)), L("error");
      return;
    }
    const w = a.steps;
    if (d < 0 || d >= w.length) {
      L("done");
      return;
    }
    _(), s = d;
    const b = w[d], k = (P) => {
      var gt, it;
      const j = (gt = b.onMiss) != null ? gt : "skip";
      if (!P.element && b.target) {
        if (T(P, "全部候选落空"), j === "abort" || t.continueOnMiss === !1) {
          L("error");
          return;
        }
        if (j === "skip") {
          const wt = d + 1;
          wt >= w.length ? L("done") : A(wt);
          return;
        }
      }
      if (P.element && P.hitLevel >= 0 && N(P), $("started"), S({ type: "step", state: x(), resolved: P }), S({ type: "change", state: x() }), !n) return;
      n.mount();
      const ot = {
        index: d,
        total: w.length,
        canPrev: d > 0 && ((it = b.allow) == null ? void 0 : it.previous) !== !1,
        canNext: d < w.length - 1,
        theme: a == null ? void 0 : a.theme,
        onNext: F,
        onPrev: U,
        onSkip: K,
        onClose: () => L("closed")
      };
      n.show(P, ot), C(b, P);
    };
    if (!b.target) {
      k({ step: b, element: null, hitLevel: -2, triedSelectors: [] });
      return;
    }
    const R = (H = t.waitForElementMs) != null ? H : Tr;
    Ir(b.target, { root: t.root, timeoutMs: R, onDebug: g }).then(
      (P) => {
        !l || (a == null ? void 0 : a.steps[s]) !== b || k({
          step: b,
          element: P.element,
          hitLevel: P.hitLevel,
          triedSelectors: P.triedSelectors
        });
      },
      (P) => m(P)
    );
  }
  function F() {
    if (!l || !a) return;
    const d = a.steps[s], w = d ? gr(d.next, u) : null;
    if (w) {
      if (w.flowKey) {
        f = {
          flowKey: w.flowKey,
          ...w.route ? { route: w.route } : {},
          ...w.carryState === !0 ? { carryState: !0 } : {}
        }, g(`分支命中：交接到流程 ${w.flowKey}`), L("done");
        return;
      }
      if (w.stepId) {
        const b = a.steps.findIndex((k) => k.id === w.stepId);
        if (b >= 0) {
          g(`分支命中：跳到步骤 ${w.stepId}`), A(b);
          return;
        }
        g(`分支指向的步骤 ${w.stepId} 不存在，按顺序前进`);
      } else {
        g("分支未指定去向，结束当前流程"), L("done");
        return;
      }
    }
    if (s >= a.steps.length - 1) {
      L("done");
      return;
    }
    A(s + 1);
  }
  function U() {
    l && (s <= 0 || A(s - 1));
  }
  function K() {
    if (!(!l || !a)) {
      if (s >= a.steps.length - 1) {
        L("skipped");
        return;
      }
      A(s + 1);
    }
  }
  function Y(d) {
    return !d.steps || d.steps.length === 0 ? (m(new Error(`引导流程 ${d.key} 没有步骤`)), !1) : (a = d, s = 0, l = !0, f = null, p = 0, S({ type: "change", state: x() }), A(0), !0);
  }
  async function ft() {
    var w;
    if (l) return !1;
    const d = i.read();
    return !d || !Xt(d.route, y()) ? !1 : (i.clear(), g(`续播 ${d.flowKey}（便签来源路由 ${(w = d.route) != null ? w : "任意页"}）`), z(d.flowKey));
  }
  let Z = null;
  return t.autoResume !== !1 && t.router && (Z = t.router.onChange((d) => {
    if (l) return;
    const w = i.read();
    !w || !Xt(w.route, d) || (g(`路由切换至 ${d}，自动续播 ${w.flowKey}`), i.clear(), z(w.flowKey));
  })), {
    async start(d) {
      const w = d != null ? d : a == null ? void 0 : a.key;
      return w ? z(w) : await ft() ? !0 : (m(new Error("start() 需要 flowKey 参数；续播请调用 resume()")), !1);
    },
    async startOnce(d) {
      const w = d != null ? d : a == null ? void 0 : a.key;
      return w ? await D(w) ? (g(`跳过 ${w}：本设备已看过（如需重看，先调用 resetProgress('${w}')）`), !1) : z(w) : (m(new Error("startOnce() 需要 flowKey 参数")), !1);
    },
    resume: ft,
    pending() {
      return i.read();
    },
    async startFlow(d) {
      return Y(d);
    },
    next: F,
    prev: U,
    skipStep: K,
    skip() {
      l && L("skipped");
    },
    stop() {
      l && L("closed");
    },
    destroy() {
      _(), l = !1, n == null || n.destroy(), Z == null || Z(), Z = null, a = null, s = 0;
    },
    state: x,
    getProgress() {
      if (!a) return null;
      try {
        const d = e.getProgress(a.key);
        return d instanceof Promise ? null : d;
      } catch (d) {
        return m(d), null;
      }
    },
    setContext(d) {
      u = { ...u, ...d };
    },
    getContext() {
      return { ...u };
    },
    resetProgress(d) {
      var b;
      const w = d != null ? d : a == null ? void 0 : a.key;
      if (w)
        try {
          e.saveProgress({
            flowKey: w,
            flowVersion: (b = a == null ? void 0 : a.version) != null ? b : 0,
            stepIndex: 0,
            status: "started",
            updatedAt: Date.now()
          });
        } catch (k) {
          m(k);
        }
    },
    on: I,
    off: M
  };
}
function on(t, e, n) {
  sn(t);
  let r = { step: e, controller: new AbortController(), placeholder: n, latched: !1 };
  return t.state.__activation = r, t.state.__lastAnnouncement = void 0, r;
}
function sn(t) {
  var n;
  let e = t.state.__activation;
  e && (t.state.__activation = void 0, (n = e.waitController) == null || n.abort(), e.controller.abort());
}
function ct(t, e) {
  return t.state.__activation === e;
}
function an(t, e, n) {
  t.state.__keepReturnFocus || (t.state.__activeOnDestroyed = document.activeElement), t.state.__keepReturnFocus = n, t.state.activeIndex = e;
}
function Br(t, e) {
  t.state.__transitionCallback = e;
}
function qt(t) {
  return !!t.state.__transitionCallback;
}
function Oe(t, e) {
  return t.state.__transitionCallback === e;
}
function Nr(t) {
  let e = !!t.state.__refreshMissed;
  return t.state.__transitionCallback = void 0, e && (t.state.__refreshMissed = !1), e;
}
function Rr(t) {
  t.state.__refreshMissed = !0;
}
function Or(t, e) {
  var r;
  let n = t.state.__activation;
  n && ((r = n.waitController) == null || r.abort(), n.waitController = void 0, n.wait = e);
}
function Dr(t) {
  var n;
  let e = t.state.__activation;
  return e != null && e.wait ? (e.wait = void 0, (n = e.waitController) == null || n.abort(), e.waitController = void 0, !0) : !1;
}
function kt(t) {
  var e;
  return !!((e = t.state.__activation) != null && e.wait);
}
function ee(t, e) {
  t.state.__pendingWaitCancel = e;
}
function pe(t) {
  return !!t.state.__pendingWaitCancel;
}
function Gt(t) {
  let e = t.state.__pendingWaitCancel;
  e && (ee(t), e());
}
function Bt(t) {
  let e = t.state.__activation;
  return (e == null ? void 0 : e.placeholder) && { ...e.placeholder, step: e.step };
}
function rt(t) {
  var e, n;
  return (n = (e = Bt(t)) == null ? void 0 : e.step) != null ? n : t.state.__activeStep;
}
function Wr(t) {
  let e = t.state.__activation;
  return e != null && e.placeholder ? (e.placeholder = void 0, !0) : !1;
}
function De(t, e) {
  t.settling = e;
}
function Fr(t, e) {
  return !ct(t, e) || e.latched ? !1 : (e.latched = !0, !0);
}
function Kr(t) {
  t.done = !0;
}
function ne(t, e) {
  var n;
  !ct(t, e) || pe(t) || (e.latched = !1, (n = e.recheck) == null || n.call(e));
}
function ln(t, e) {
  return e.latched || pe(t);
}
function We(t, e) {
  return !!e.settling || ln(t, e);
}
function cn(t, e) {
  let n = t.state.__activation;
  return (n == null ? void 0 : n.step) === e && !!n.done;
}
function O(t, e, n) {
  var r;
  return (r = e == null ? void 0 : e[n]) != null ? r : t.config[n];
}
function ve(t) {
  return !!O(t, t.state.activeStep, "allowPageInteraction");
}
function un(t, e) {
  if (e.advanceOn !== void 0) return e.advanceOn || void 0;
  if (e.advanceOnClick !== void 0) return e.advanceOnClick ? "click" : void 0;
  let n = t.config.advanceOn;
  return n === void 0 ? t.config.advanceOnClick ? "click" : void 0 : n || void 0;
}
function zr(t, e) {
  var n;
  return e.advanceOn === void 0 ? (n = e.advanceOnClick) != null ? n : t.config.advanceOn === void 0 && !!t.config.advanceOnClick : !1;
}
function me(t) {
  return t ? typeof t == "string" || Array.isArray(t) ? { types: [t].flat() } : { types: [t.event].flat(), when: t.when, strict: t.strict } : { types: [] };
}
const st = ["press0", "click"], dn = { click: st, dblclick: [...st, "dblclick"], mousedown: st, mouseup: st, pointerdown: st, pointerup: st, contextmenu: ["press2", "contextmenu", "auxclick"], auxclick: ["press1", "press2", "auxclick"] };
function Nt(t) {
  return t in dn;
}
function re(t, e = {}) {
  t.config = { animate: !0, duration: 400, allowClose: !0, allowScroll: !0, overlayClickBehavior: "close", overlayOpacity: 0.7, smoothScroll: !1, disableActiveInteraction: !1, advanceOnClick: !1, skipMissingElement: !1, waitForElement: 0, showProgress: !1, stagePadding: 10, stageRadius: 5, popoverOffset: 10, showButtons: ["next", "previous", "close"], disableButtons: [], overlayColor: "#000", ...e };
}
function W(t, e, n) {
  let r = e || t.state;
  return { config: t.config, state: r, driver: t.driver, index: r.activeIndex, ...n ? { reason: n } : {} };
}
function Hr(t, e, n) {
  var o;
  let r = { tour: n, ui: e, config: {}, state: {}, consumed: /* @__PURE__ */ new WeakSet() };
  return re(r, t), Object.assign(r.tour, (o = e.controls) == null ? void 0 : o.call(e, r)), r;
}
const fn = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"], oe = /* @__PURE__ */ new WeakMap();
function pn(t, e, n) {
  he(t);
  let r = (o) => {
    let i = o.target;
    t.contains(i) && ((!n || n(i)) && (o.preventDefault(), o.stopPropagation(), o.stopImmediatePropagation()), o.type === "click" && (e == null || e(o)));
  };
  for (let o of fn) document.addEventListener(o, r, !0);
  oe.set(t, r);
}
function he(t) {
  let e = oe.get(t);
  if (e) {
    for (let n of fn) document.removeEventListener(n, e, !0);
    oe.delete(t);
  }
}
function ut(t) {
  return typeof t == "function" ? t() : typeof t == "string" ? document.querySelector(t) : t;
}
const ie = "driver-dummy-element";
function V(t) {
  return !t || t.id === "driver-dummy-element";
}
const lt = "driver-allowed-element", Rt = "driver-active-element-raised", vn = "driver-page-interactive";
function Ot(t) {
  return !!t.closest(`.${lt}`);
}
function qr(t) {
  let e = window.getComputedStyle(t);
  return [e.overflow, e.overflowX, e.overflowY].some((n) => n === "auto" || n === "scroll");
}
function Ct(t, e, n, r) {
  return (t /= r / 2) < 1 ? n / 2 * t * t + e : -n / 2 * (--t * (t - 2) - 1) + e;
}
const Fe = 'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"]):not([disabled])';
function Vr(t) {
  return t.flatMap((e) => {
    let n = e.matches(Fe), r = Array.from(e.querySelectorAll(Fe));
    return [...n ? [e] : [], ...r];
  });
}
function jr(t) {
  return getComputedStyle(t).pointerEvents !== "none" && Qr(t);
}
function mn(t) {
  return Vr(t).filter(jr);
}
function hn(t, e, n) {
  var o, i;
  if (!t || Xr(t)) return;
  let r = t.offsetHeight > window.innerHeight;
  t.scrollIntoView({ behavior: !e || Ur(t) ? "auto" : "smooth", inline: (o = n == null ? void 0 : n.inline) != null ? o : "center", block: (i = n == null ? void 0 : n.block) != null ? i : r ? "start" : "center" });
}
function Ur(t) {
  if (!t || !t.parentElement) return;
  let e = t.parentElement;
  return e.scrollHeight > e.clientHeight;
}
function Xr(t) {
  let e = t.getBoundingClientRect();
  return e.top >= 0 && e.left >= 0 && e.bottom <= (window.innerHeight || document.documentElement.clientHeight) && e.right <= (window.innerWidth || document.documentElement.clientWidth) && !Zr(t, e);
}
function Ke(t) {
  var r;
  let e = (r = t.assignedSlot) != null ? r : t.parentElement;
  if (e) return e;
  let n = t.parentNode;
  return n instanceof ShadowRoot ? n.host : null;
}
function Gr(t, e) {
  try {
    return t.matches(e);
  } catch {
    return !1;
  }
}
function Jr(t) {
  return /paint|strict|content/.test(t.contain || "");
}
function Yr(t, e) {
  return e !== "absolute" && e !== "fixed" || (t.transform || "none") !== "none" || (t.perspective || "none") !== "none" || (t.filter || "none") !== "none" || /layout|paint|strict|content/.test(t.contain || "") || /transform|perspective|filter/.test(t.willChange || "") || e === "absolute" && t.position !== "static";
}
const Lt = (t) => !!t && t !== "visible", At = (t, e, n) => Math.min(Math.max(t, e), n);
function _t(t) {
  var a;
  let { left: e, top: n, right: r, bottom: o } = t.getBoundingClientRect(), i = getComputedStyle(t).position;
  for (let s = Ke(t); s && !(s === document.body || s === document.documentElement); s = Ke(s)) {
    let l = getComputedStyle(s);
    if (!Yr(l, i)) continue;
    let c = Jr(l), u = (l.overflow || "").split(" "), f = c || Lt(l.overflowX) || Lt(u[0]), p = c || Lt(l.overflowY) || Lt((a = u[1]) != null ? a : u[0]);
    if (f || p) {
      let v = s.getBoundingClientRect(), y = v.left + s.clientLeft, h = v.top + s.clientTop, g = y + (s.clientWidth || v.width), S = h + (s.clientHeight || v.height);
      f && (e = At(e, y, g), r = At(r, y, g)), p && (n = At(n, h, S), o = At(o, h, S));
    }
    if (Gr(s, ":modal, :popover-open")) break;
    i = l.position;
  }
  return new DOMRect(e, n, r - e, o - n);
}
function Zr(t, e) {
  let n = _t(t);
  return n.width < e.width || n.height < e.height;
}
function Qr(t) {
  return !!(t.offsetWidth || t.offsetHeight || t.getClientRects().length);
}
const ze = /* @__PURE__ */ new WeakSet();
function ge(t) {
  let e = t.closest("dialog[open]");
  if (!e) return document.body;
  if (!("showPopover" in e)) return e;
  let n = e.querySelector(":scope > .driver-layer");
  return n || (n = document.createElement("div"), n.className = "driver-layer", n.setAttribute("popover", "manual"), e.appendChild(n)), ze.has(e) || (ze.add(e), e.addEventListener("close", () => {
    var r;
    (r = e.querySelector(":scope > .driver-layer:popover-open")) == null || r.hidePopover();
  })), n.matches(":popover-open") || n.showPopover(), n;
}
function gn(t) {
  t != null && t.classList.contains("driver-layer") && !t.childElementCount && t.remove();
}
function wn(t) {
  let e = t.parentElement;
  t.remove(), gn(e);
}
function yn(t, e, n = !1) {
  if (n && e !== document.body) {
    e.prepend(t);
    return;
  }
  e.appendChild(t);
}
function bn(t, e, n = !1) {
  let r = ge(e), o = t.parentElement;
  return o === r ? !1 : (yn(t, r, n), gn(o), !0);
}
function to(t) {
  return t instanceof HTMLElement ? t.isContentEditable || !!t.closest("input, textarea, select, [role=combobox], [role=grid], [role=listbox], [role=menu], [role=menubar], [role=radiogroup], [role=slider], [role=spinbutton], [role=tablist], [role=textbox], [role=tree], [role=treegrid]") : !1;
}
const eo = 2 ** 31 - 1;
function xn(t) {
  return t > eo;
}
function He(t, e, n, r, o, i, a) {
  let s;
  if (t === "start") s = e - i;
  else if (t === "end") s = e - r + n + i;
  else if (t === "center") s = e + n / 2 - r / 2;
  else return 0;
  return Math.max(Math.min(s, o - r - a), a);
}
function Vt(t, e, n) {
  var U;
  let { align: r, side: o } = n, i = n.centered ? "over" : o, a = n.padding, { style: s, classList: l } = t.wrapper, { width: c, height: u } = t.wrapper.getBoundingClientRect(), f = c + n.offset, p = u + n.offset, v = t.arrow.getBoundingClientRect(), y = _t(e), h = y.top - p, g = h >= 0, S = window.innerHeight - (y.bottom + p), I = S >= 0, M = y.left - f, B = M >= 0, m = window.innerWidth - (y.right + f), x = m >= 0, _ = v.width, $ = () => He(r, y.top, y.height, u, window.innerHeight, a, _), T = () => He(r, y.left, y.width, c, window.innerWidth, a, _), N = !g && !I && !B && !x, L = i;
  i === "top" && g ? x = B = I = !1 : i === "bottom" && I ? x = B = g = !1 : i === "left" && B ? x = g = I = !1 : i === "right" && x && (B = g = I = !1);
  let E = (K, Y) => {
    s[K] = Y === void 0 ? "auto" : `${Y}px`;
  }, D = window.innerWidth / 2 - c / 2, z = window.innerWidth - c - _, C = window.innerHeight - u - _;
  i === "over" ? (E("left", D), E("right"), E("top", window.innerHeight / 2 - u / 2), E("bottom")) : N ? (E("left", D), E("right"), E("bottom", 10), E("top")) : B ? (E("left", Math.min(M, z)), E("top", $()), E("bottom"), E("right"), L = "left") : x ? (E("right", Math.min(m, z)), E("top", $()), E("bottom"), E("left"), L = "right") : g ? (E("top", Math.min(h, C)), E("left", T()), E("bottom"), E("right"), L = "top") : I && (E("left", T()), E("bottom", Math.min(S, C)), E("top"), E("right"), L = "bottom"), ro(t, N ? "over" : L, r, y);
  let A = `driver-popover-side-${L}`, F = `driver-popover-align-${r}`;
  [...l].filter((K) => K.startsWith("driver-popover-side-") || K.startsWith("driver-popover-align-")).filter((K) => K !== A && K !== F).forEach((K) => l.remove(K)), l.contains(A) || l.add(A), l.contains(F) || l.add(F), (U = n.onPositioned) == null || U.call(n);
}
function qe(t, e, n, r, o, i = 10) {
  let a = r - n;
  return t <= n && e >= r ? o === "start" ? 15 + i / 2 : o === "end" ? a - 15 - i / 2 : a / 2 : (Math.min(Math.max(t, n), r) + Math.min(Math.max(e, n), r)) / 2 - n;
}
function Ve(t, e, n = 10) {
  let r = e - 15 - n;
  if (r < 15) return Math.max(0, (e - n) / 2);
  let o = t - n / 2;
  return Math.min(Math.max(o, 15), r);
}
function no(t, e, n) {
  return t === "left" || t === "right" ? e.bottom > n.top && e.top < n.bottom ? t : e.bottom <= n.top ? "bottom" : "top" : e.right > n.left && e.left < n.right ? t : e.right <= n.left ? "right" : "left";
}
function ro(t, e, n, r) {
  let o = t.arrow;
  if (o.className = "driver-popover-arrow", o.style.top = "", o.style.right = "", o.style.bottom = "", o.style.left = "", e === "over") {
    o.classList.add("driver-popover-arrow-none");
    return;
  }
  let i = t.wrapper.getBoundingClientRect(), a = o.getBoundingClientRect().width || 10, s = no(e, r, i);
  if (o.classList.add(`driver-popover-arrow-side-${s}`), s === "left" || s === "right") {
    let l = qe(r.top, r.bottom, i.top, i.bottom, n, a);
    o.style.top = `${Ve(l, i.height, a)}px`;
  } else {
    let l = qe(r.left, r.right, i.left, i.right, n, a);
    o.style.left = `${Ve(l, i.width, a)}px`;
  }
}
function oo(t) {
  t && (t.wrapper.style.display = "none");
}
const je = /* @__PURE__ */ new WeakMap(), Ue = /* @__PURE__ */ new WeakMap();
function et(t, e) {
  Ue.get(t) !== e && (t.innerHTML = e, Ue.set(t, e));
}
function J(t, e) {
  t.style.display = e ? "" : "none";
}
const Xe = /* @__PURE__ */ new WeakSet();
function _n(t) {
  t == null || t.setAttribute("tabindex", "-1"), t == null || t.focus();
}
function bt(t, e) {
  let n = t.closest(".driver-popover");
  e && document.activeElement === t && (_n(n), Xe.add(t)), t.disabled = e, t.classList.toggle(kn, e), !e && Xe.delete(t) && n && document.activeElement === n && t.focus();
}
const Dt = "driver-popover-instruction-text", kn = "driver-popover-btn-disabled";
function io(t, e, n) {
  let r = (t.getAttribute("aria-describedby") || "").split(/\s+/).filter((o) => o && o !== e);
  n && r.push(e), t.setAttribute("aria-describedby", r.join(" "));
}
function En(t, e) {
  let n = q("div", e), r = t.footer.parentNode === t.wrapper ? t.footer : null;
  return t.wrapper.insertBefore(n, r), n;
}
function so(t) {
  let e = En(t, "driver-popover-instruction"), n = q("span", "driver-popover-instruction-indicator");
  n.setAttribute("aria-hidden", "true"), e.append(q("span", Dt, Dt), n), t.instruction = e, t.instructionIndicator = n;
}
function ao(t, e) {
  let n = !!e.isGated;
  (n || e.instruction) && !t.instruction && so(t);
  let { instruction: r, instructionIndicator: o, wrapper: i, nextButton: a } = t;
  if (!r || !o) return;
  let s = e.instruction || "";
  i.classList.toggle("driver-popover-has-instruction", n), i.classList.toggle("driver-popover-instruction-done", n && !!e.isDone), io(i, Dt, !!s);
  let l = r.querySelector(`:scope > .${Dt}`);
  l && s && et(l, s), J(r, !!s), n ? (a.setAttribute("aria-disabled", "true"), a.classList.add(kn)) : a.removeAttribute("aria-disabled");
}
function lo(t, e) {
  e.feedback && !t.feedback && (t.feedback = En(t, "driver-popover-feedback")), t.feedback && (et(t.feedback, e.feedback || ""), J(t.feedback, !!e.feedback));
}
function Sn(t, e) {
  let { title: n, description: r, showButtons: o, disableButtons: i, showProgress: a, nextBtnText: s, prevBtnText: l, progressText: c } = e;
  et(t.nextButton, s), et(t.previousButton, l), et(t.progress, c), t.closeButton.setAttribute("aria-label", e.closeBtnLabel), t.nextButton.classList.toggle("driver-popover-done-btn", !!e.doneButton), n && et(t.title, n), J(t.title, !!n), r && et(t.description, r), J(t.description, !!r);
  let u = o.includes("next") || o.includes("previous") || a;
  J(t.closeButton, o.includes("close")), J(t.footer, u), J(t.progress, a), J(t.nextButton, o.includes("next")), J(t.previousButton, o.includes("previous")), bt(t.nextButton, i.includes("next")), bt(t.previousButton, i.includes("previous")), bt(t.closeButton, i.includes("close")), ao(t, e), lo(t, e);
  let f = t.wrapper;
  f.classList.remove(...je.get(f) || []);
  let p = (e.popoverClass || "").split(/\s+/).filter(Boolean);
  f.classList.add(...p), je.set(f, p);
}
function co(t, e) {
  var n;
  if (t.disabled) return !0;
  for (let r = t; r && r !== e; r = r.parentElement) if (((n = r.style) == null ? void 0 : n.display) === "none") return !0;
  return !1;
}
function uo(t, e, n) {
  let r = document.activeElement, o = !!r && t.wrapper.contains(r) && r !== t.wrapper;
  Sn(t, n), o && (!r.isConnected || co(r, t.wrapper)) && (t.wrapper.setAttribute("tabindex", "-1"), t.wrapper.focus()), Vt(t, e, n.position), Cn(t, e, n.position);
}
function fo(t, e) {
  var o;
  let n = vo();
  ge(t).appendChild(n.wrapper);
  let r = n.wrapper;
  return r.className = "driver-popover", Sn(n, e), r.style.display = "block", r.style.left = "", r.style.top = "", r.style.bottom = "", r.style.right = "", r.id = "driver-popover-content", r.setAttribute("role", "dialog"), r.setAttribute("aria-labelledby", "driver-popover-title"), n.arrow.className = "driver-popover-arrow", pn(n.wrapper, (i) => {
    var s, l, c, u;
    let a = i.target instanceof Element ? i.target : (s = i.target) == null ? void 0 : s.parentElement;
    if (a) {
      if (a.closest(".driver-popover-next-btn")) return (l = e.onNextClick) == null ? void 0 : l.call(e);
      if (a.closest(".driver-popover-prev-btn")) return (c = e.onPrevClick) == null ? void 0 : c.call(e);
      if (a.closest(".driver-popover-close-btn")) return (u = e.onCloseClick) == null ? void 0 : u.call(e);
    }
  }, (i) => n.description.contains(i) || n.title.contains(i) ? !1 : !!i.closest(".driver-popover-prev-btn, .driver-popover-next-btn, .driver-popover-close-btn")), (o = e.onRender) == null || o.call(e, n), Vt(n, t, e.position), Cn(n, t, e.position), e.scrollIntoView !== !1 && hn(r, e.smoothScroll, { block: "nearest", inline: "nearest" }), e.keepFocus || po(n), n;
}
function po(t) {
  let { nextButton: e, wrapper: n } = t;
  e.isConnected && e.style.display !== "none" && !e.disabled && !e.hasAttribute("aria-disabled") && e.focus(), document.activeElement !== e && _n(n);
}
const Ge = /* @__PURE__ */ new WeakMap(), Jt = /* @__PURE__ */ new WeakSet();
function Cn(t, e, n) {
  Ge.set(t, { anchor: e, position: n }), t.wrapper.querySelectorAll("img").forEach((r) => {
    if (r.complete || Jt.has(r)) return;
    Jt.add(r);
    let o = () => {
      Jt.delete(r);
      let i = Ge.get(t);
      i && t.wrapper.isConnected && Vt(t, i.anchor, i.position);
    };
    r.addEventListener("load", o, { once: !0 }), r.addEventListener("error", o, { once: !0 });
  });
}
function q(t, e, n) {
  let r = document.createElement(t);
  return n && (r.id = n), r instanceof HTMLButtonElement && (r.type = "button"), r.className = e, r;
}
function vo() {
  let t = q("div", "driver-popover");
  t.setAttribute("aria-describedby", "driver-popover-description");
  let e = q("div", "driver-popover-arrow"), n = q("div", "driver-popover-title", "driver-popover-title");
  n.style.display = "none", n.innerText = "Popover Title";
  let r = q("div", "driver-popover-description", "driver-popover-description");
  r.style.display = "none", r.innerText = "Popover description is here";
  let o = q("button", "driver-popover-close-btn");
  o.innerHTML = "&times;";
  let i = q("div", "driver-popover-footer"), a = q("span", "driver-popover-progress-text"), s = q("span", "driver-popover-navigation-btns"), l = q("button", "driver-popover-prev-btn driver-popover-footer-btn");
  l.innerHTML = "Previous";
  let c = q("button", "driver-popover-next-btn driver-popover-footer-btn");
  return c.innerHTML = "Next", s.append(l, c), i.append(a, s), t.append(o, e, n, r, i), { wrapper: t, arrow: e, title: n, description: r, footer: i, previousButton: l, nextButton: c, closeButton: o, footerButtons: s, progress: a };
}
function we(t) {
  t && (he(t.wrapper), wn(t.wrapper));
}
const Je = "http://www.w3.org/2000/svg";
function Ln() {
  return `0 0 ${window.innerWidth} ${window.innerHeight}`;
}
function mo(t, e, n, r) {
  let o = document.createElementNS(Je, "svg");
  o.setAttribute("class", t), o.setAttribute("viewBox", Ln()), o.setAttribute("preserveAspectRatio", "xMinYMin slice"), o.style.fillRule = "evenodd";
  let i = document.createElementNS(Je, "path");
  return i.setAttribute("d", e), i.style.fill = n, i.style.opacity = `${r}`, i.style.pointerEvents = "auto", o.appendChild(i), o;
}
function An(t, e) {
  let n = t.width + e.padding * 2, r = t.height + e.padding * 2, o = Math.min(e.radius, n / 2, r / 2);
  return { x: t.x - e.padding, y: t.y - e.padding, width: n, height: r, radius: Math.floor(Math.max(o, 0)) };
}
function $n(t, e) {
  let n = window.innerWidth, r = window.innerHeight, o = An(t, e), i = o.radius, a = o.x + i, s = o.y, l = o.width - i * 2, c = o.height - i * 2;
  return `M${n},0L0,0L0,${r}L${n},${r}L${n},0Z
    M${a},${s} h${l} a${i},${i} 0 0 1 ${i},${i} v${c} a${i},${i} 0 0 1 -${i},${i} h-${l} a${i},${i} 0 0 1 -${i},-${i} v-${c} a${i},${i} 0 0 1 ${i},-${i} z`;
}
function Ye(t, e, n) {
  return e > t.x && e < t.x + t.width && n > t.y && n < t.y + t.height;
}
function ho(t, e) {
  let n = (l, c) => e.some((u) => Ye(u, l, c)), r = (l, c) => [...new Set([t, ...e].flatMap((u) => [u[l], u[l] + u[c]]))].sort((u, f) => u - f), o = r("x", "width"), i = r("y", "height"), a = "";
  o.forEach((l, c) => {
    i.forEach((u, f) => {
      let p = o[c + 1] - l, v = i[f + 1] - u, y = l + p / 2, h = u + v / 2;
      n(y, h) && !Ye(t, y, h) && (a += `M${l},${u}h${p}v${v}h-${p}z`);
    });
  });
  let s = t.radius;
  for (let l of [0, 1]) for (let c of [0, 1]) {
    let u = t.x + l * t.width, f = t.y + c * t.height, p = l ? -s : s, v = c ? -s : s;
    s && n(u + p / 2, f + v / 2) && (a += `M${u},${f}h${p}a${s},${s} 0 0 ${l ^ c} ${-p},${v}z`);
  }
  return a;
}
function go(t, e, n, r, o) {
  let i = t.state.__activeStagePosition, a = i || _t(r), s = _t(o);
  i = { x: Ct(e, a.x, s.x - a.x, n), y: Ct(e, a.y, s.y - a.y, n), width: Ct(e, a.width, s.width - a.width, n), height: Ct(e, a.height, s.height - a.height, n) }, be(t, i, o), t.state.__activeStagePosition = i;
}
function ye(t, e) {
  if (!e) return;
  let n = _t(e), r = { x: n.x, y: n.y, width: n.width, height: n.height };
  t.state.__activeStagePosition = r, be(t, r, e);
}
function Ze(t) {
  let e = t.state.__activeStagePosition, n = t.state.__overlaySvg;
  !e || !n || n.setAttribute("viewBox", Ln());
}
function wo(t, e, n) {
  let r = _o(t, e);
  return yn(r, ge(n), !0), pn(r, (o) => {
    o.target.tagName === "path" && t.tour.overlayClick();
  }), t.state.__overlaySvg = r, r;
}
function yo(t) {
  t.style.animation = "none";
}
function bo(t, e) {
  bn(t, e, !0) && yo(t);
}
function xo(t, e) {
  let n = t.closest("dialog");
  return n ? ho(e, Array.from(n.querySelectorAll(".driver-allowed-element")).map((r) => r.getBoundingClientRect())) : "";
}
function be(t, e, n) {
  var s;
  let r = (s = t.state.__overlaySvg) != null ? s : wo(t, e, n);
  bo(r, n);
  let o = r.firstElementChild;
  if ((o == null ? void 0 : o.tagName) !== "path") return;
  let i = In(t), a = $n(e, i) + xo(r, An(e, i));
  o.getAttribute("d") !== a && o.setAttribute("d", a);
}
function Qe(t, e = !1) {
  let n = t.state.__activeStagePosition, r = t.state.activeElement, o = t.state.__overlaySvg;
  n && r && o && (e || o.closest("dialog")) && be(t, n, r);
}
function In(t) {
  let e = t.state.activeElement;
  return e && (V(e) || Ot(e)) ? { padding: 0, radius: 0 } : { padding: t.config.stagePadding || 0, radius: t.config.stageRadius || 0 };
}
function _o(t, e) {
  let n = mo("driver-overlay driver-overlay-animated", $n(e, In(t)), t.config.overlayColor || "rgb(0,0,0)", `${t.config.overlayOpacity}`);
  return n.setAttribute("version", "1.1"), n.style.cssText += "clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:2;z-index:10000;position:fixed;top:0;left:0;width:100%;height:100%", n.firstElementChild.style.cursor = "auto", n;
}
function ko(t) {
  let e = t.state.__overlaySvg;
  e && (he(e), wn(e));
}
function Mn(t, e) {
  return O(t, e, "allowedElements");
}
function Tn(t) {
  return t ? typeof t == "function" ? Array.from(t() || []) : (Array.isArray(t) ? t : [t]).flatMap((e) => typeof e == "string" ? Array.from(document.querySelectorAll(e)) : e ? [e] : []) : [];
}
function Eo(t, e, n) {
  let r = Mn(t, e);
  if (!r) return;
  let o = /* @__PURE__ */ new Set(), i, a = () => {
    if (n.aborted) return;
    let u = new Set(Tn(r));
    o.forEach((v) => {
      !u.has(v) && v.classList.contains("driver-allowed-element") && v.classList.remove(lt);
    }), u.forEach((v) => {
      v.classList.contains("driver-allowed-element") || v.classList.add(lt);
    }), o = u;
    let f = t.state.activeElement, p = !!f && !V(f) && Ot(f);
    f && p !== f.classList.contains("driver-active-element-raised") && (f.classList.toggle(Rt, p), Qe(t, !0));
  }, s = () => {
    i === void 0 && (i = window.requestAnimationFrame(() => {
      i = void 0, a(), Qe(t);
    }));
  }, l = new MutationObserver((u) => {
    let f = !1;
    u.forEach((p) => {
      var y;
      let v = p.target;
      (y = v.closest) != null && y.call(v, ".driver-layer, .driver-overlay, .driver-popover") || (f = !0, p.attributeName === "class" && o.has(v) && !v.classList.contains("driver-allowed-element") && v.classList.add(lt));
    }), f && s();
  }), c = typeof r == "function" || [r].flat().some((u) => typeof u == "string");
  a(), l.observe(document.body, { childList: !0, subtree: !0, attributes: !0, ...c ? {} : { attributeFilter: ["class"] } }), t.state.__syncAllowedElements = a, n.addEventListener("abort", () => {
    l.disconnect(), i !== void 0 && window.cancelAnimationFrame(i), o.forEach((u) => u.classList.remove(lt)), t.state.__syncAllowedElements === a && (t.state.__syncAllowedElements = void 0);
  });
}
function Pn(t, e, n) {
  let r = document.activeElement;
  if (!r || r === document.body) return !1;
  let o = O(t, n, "disableActiveInteraction") !== !0;
  return !V(e) && o && e.contains(r) ? !0 : Tn(Mn(t, n)).some((i) => i.contains(r));
}
function So(t) {
  if (t.state.__liveRegion) return;
  let e = document.createElement("div");
  e.className = "driver-live-region", e.setAttribute("aria-live", "polite"), e.setAttribute("aria-atomic", "true"), e.style.cssText = "position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0", document.body.appendChild(e), t.state.__liveRegion = e;
}
function xe(t, e) {
  let n = t.state.__liveRegion, r = e.trim();
  !n || !r || t.state.__lastAnnouncement === r || (t.state.__lastAnnouncement = r, n.textContent = r);
}
function Co(t) {
  var e;
  (e = t.state.__liveRegion) == null || e.remove();
}
function Bn(t, e) {
  return !O(t, e, "skipMissingElement") || !e.element ? !1 : !ut(e.element);
}
function Wt(t, e, n) {
  let r = t.config.steps || [];
  for (let o = e; o >= 0 && o < r.length; o += n) if (!Bn(t, r[o])) return o;
}
function nt(t, e) {
  let n = t.state.activeIndex;
  return n !== void 0 && Wt(t, n + e, e) === void 0;
}
function Lo(t, e) {
  var o, i;
  let n = nt(t, 1), r = ((o = e == null ? void 0 : e.popover) == null ? void 0 : o.onDoneClick) || t.config.onDoneClick;
  return n && r ? r : ((i = e == null ? void 0 : e.popover) == null ? void 0 : i.onNextClick) || t.config.onNextClick;
}
function Nn(t, e) {
  var n;
  return ((n = e == null ? void 0 : e.popover) == null ? void 0 : n.onPrevClick) || t.config.onPrevClick;
}
function Rn(t, e) {
  var n;
  return ((n = e == null ? void 0 : e.popover) == null ? void 0 : n.onCloseClick) || t.config.onCloseClick;
}
function On(t, e, n) {
  let r = (t.config.steps || []).length;
  return e.replace("{{current}}", `${n + 1}`).replace("{{total}}", `${r}`);
}
const Ao = ["next", "previous", "close"];
function $o(t, e) {
  return { index: e, hasNext: Wt(t, e + 1, 1) !== void 0, hasPrevious: Wt(t, e - 1, -1) !== void 0 };
}
function _e(t, e = {}, n) {
  var s, l, c, u, f, p, v;
  let r = t.config, o = e.showButtons || r.showButtons, i = r.progressText || "{{current}} of {{total}}", a = { showProgress: (l = (s = e.showProgress) != null ? s : r.showProgress) != null ? l : !1, prevBtnText: (c = e.prevBtnText) != null ? c : r.prevBtnText || "Previous", closeBtnLabel: (u = e.closeBtnLabel) != null ? u : r.closeBtnLabel || "Close", popoverClass: e.popoverClass || r.popoverClass || "" };
  return n ? { ...a, showButtons: Ao.filter((y) => (y !== "close" || r.allowClose) && (!o || o.includes(y))), disableButtons: [...r.disableButtons || [], ...n.hasPrevious ? [] : ["previous"]], progressText: On(t, e.progressText || i, n.index), nextBtnText: n.hasNext ? (f = e.nextBtnText) != null ? f : r.nextBtnText || "Next" : e.doneBtnText || r.doneBtnText || "Done" } : { ...a, showButtons: o || [], disableButtons: e.disableButtons || r.disableButtons || [], progressText: (p = e.progressText) != null ? p : i, nextBtnText: (v = e.nextBtnText) != null ? v : r.nextBtnText || "Next" };
}
function Ft(t, e) {
  let n = (t.config.steps || [])[e], r = n.popover || {}, o = $o(t, e), i = _e(t, r, o);
  return { ...n, popover: { showButtons: i.showButtons, nextBtnText: o.hasNext ? void 0 : i.nextBtnText, disableButtons: i.disableButtons, showProgress: i.showProgress, onNextClick: r.onNextClick || t.config.onNextClick || t.tour.moveNext, onPrevClick: Nn(t, n) || t.tour.movePrevious, onCloseClick: Rn(t, n) || t.tour.close, ...r, progressText: i.progressText } };
}
function dt(t) {
  var e;
  return !!((e = t == null ? void 0 : t.popover) != null && e.instruction) && !jt(t);
}
const Dn = /* @__PURE__ */ new WeakSet();
function jt(t) {
  return !!t && Dn.has(t);
}
function Io(t) {
  return Dn.add(t), t;
}
function Wn(t, e, n) {
  var o, i;
  let r = t.config.stagePadding || 0;
  return { side: ((o = n.popover) == null ? void 0 : o.side) || "bottom", align: ((i = n.popover) == null ? void 0 : i.align) || "start", offset: r + (t.config.popoverOffset || 0), padding: r, centered: V(e), onPositioned: () => {
    var s;
    let a = ((s = n.popover) == null ? void 0 : s.onPopoverPositioned) || t.config.onPopoverPositioned;
    a && t.state.popover && a(t.state.popover, W(t));
  } };
}
function Mo(t, e) {
  let n = t.state.__activation;
  return n != null && n.popoverPatch && n.step === e ? n.popoverPatch : void 0;
}
function Fn(t, e) {
  var i;
  let n = Mo(t, e), r = { ...e.popover, ...n }, o = _e(t, r);
  return (n == null ? void 0 : n.popoverClass) !== void 0 && (o.popoverClass = n.popoverClass), (n == null ? void 0 : n.progressText) !== void 0 && (o.progressText = On(t, n.progressText, (i = t.state.activeIndex) != null ? i : 0)), { popover: r, options: o };
}
function Kn(t, e) {
  let { showButtons: n, disableButtons: r } = e ? Fn(t, e).options : _e(t);
  return { showButtons: n, disableButtons: r };
}
function zn(t, e, n) {
  let { popover: r, options: o } = Fn(t, n), i = t.state.__activation, a = dt(n);
  return { ...o, title: r.title, description: r.description, isGated: a, isDone: a && cn(t, n), instruction: a || jt(n) ? r.instruction : void 0, feedback: (i == null ? void 0 : i.step) === n ? i.feedback : void 0, doneButton: nt(t, 1), smoothScroll: t.config.smoothScroll, scrollIntoView: O(t, n, "scrollIntoView"), onNextClick: t.tour.pressNext, onPrevClick: t.tour.previous, onCloseClick: () => {
    var l;
    t.state.__destroyReason = "close";
    let s = Rn(t, n);
    return s ? s((l = t.state.activeElement) != null ? l : e, n, W(t)) : t.tour.requestClose();
  }, onRender: (s) => {
    var l;
    t.state.popover = s, (l = r.onPopoverRender || t.config.onPopoverRender) == null || l(s, W(t));
  }, position: Wn(t, e, n) };
}
function Hn(t, e, n) {
  let r = !V(e) && O(t, n, "disableActiveInteraction") !== !0;
  if (!(O(t, n, "focus") !== "element" || !r)) return mn([e])[0];
}
function To(t, e, n) {
  var r;
  Pn(t, e, n) || ((r = Hn(t, e, n)) == null || r.focus({ preventScroll: !0 }));
}
function se(t, e, n) {
  we(t.state.popover);
  let r = Pn(t, e, n) || O(t, n, "focus") === "none" || !!Hn(t, e, n), o = fo(e, { ...zn(t, e, n), keepFocus: r });
  qn(t), r && xe(t, ae(o).filter(Boolean).join(". "));
}
function ae(t) {
  return [t.title, t.description, t.instruction].map((e) => !e || e.style.display === "none" ? "" : e.textContent || "");
}
function qn(t) {
  kt(t) && Un(t);
}
function Vn(t, e, n) {
  let r = t.state.popover;
  r && (uo(r, e, zn(t, e, n)), qn(t));
}
function jn(t, e, n) {
  let r = t.state.popover;
  r && Vt(r, e, Wn(t, e, n));
}
function Un(t) {
  let e = t.state.popover;
  !e || e.wrapper.style.display === "none" || (e.wrapper.classList.add("driver-popover-waiting"), e.wrapper.setAttribute("aria-busy", "true"), bt(e.nextButton, !0), bt(e.previousButton, !0));
}
function Po(t, e, n) {
  let r = t.state.popover;
  !r || r.wrapper.style.display === "none" || (r.wrapper.classList.remove("driver-popover-waiting"), r.wrapper.removeAttribute("aria-busy"), e && n && Vn(t, e, n));
}
function tn(t, e) {
  var o, i;
  if (!Fr(t, e)) return;
  let n = (o = O(t, e.step, "advanceDelay")) != null ? o : 0;
  if (n <= 0) {
    t.tour.next(), ne(t, e);
    return;
  }
  Kr(e), t.tour.refreshPopover(), dt(e.step) && t.ui.announce(t, ((i = e.step.popover) == null ? void 0 : i.doneBtnText) || t.config.doneBtnText || "Done");
  let r = window.setTimeout(() => {
    ct(t, e) && (t.tour.next(), ne(t, e));
  }, n);
  e.controller.signal.addEventListener("abort", () => window.clearTimeout(r));
}
function Ut(t) {
  var n, r;
  let e = Bt(t);
  return { element: (n = e == null ? void 0 : e.element) != null ? n : t.state.activeElement, step: (r = e == null ? void 0 : e.step) != null ? r : t.state.activeStep };
}
function Kt(t, e) {
  Or(t, e), t.ui.showWaiting(t);
}
function Xn(t, e, n, r) {
  var s;
  let o = t.state.__activation, i = O(t, e, "onWaitingForElement");
  if (!i || !(o != null && o.wait)) return;
  (s = o.waitController) == null || s.abort();
  let a = new AbortController();
  o.waitController = a, i(r, e, { ...W(t), index: n, signal: a.signal });
}
function le(t) {
  let e = Ut(t);
  Dr(t) && t.ui.hideWaiting(t, e.element, e.step);
}
function Bo(t, e, n, r) {
  let o = t.state.__activation, i, a = () => {
    c.disconnect(), window.clearTimeout(u), i !== void 0 && window.cancelAnimationFrame(i);
  }, s = (f) => {
    a(), ee(t), r(f), o && ne(t, o);
  }, l = () => {
    i = void 0, ut(e.element) && s(!0);
  }, c = new MutationObserver(() => {
    i != null || (i = window.requestAnimationFrame(l));
  }), u = xn(n) ? void 0 : window.setTimeout(() => s(!1), n);
  ee(t, a), c.observe(document.documentElement, { childList: !0, subtree: !0, attributes: !0 });
}
function No(t, e) {
  let n = Ft(t, e), r = ce(t, n), o = !!t.state.activeStep;
  if (r === "stay" || typeof r == "string" && !o) {
    t.tour.drive(e, !0);
    return;
  }
  let i = t.state.__activation;
  if (le(t), typeof r == "string") return;
  let a = r(void 0, n, { ...W(t), index: e, cause: "timeout" }), s = !t.state.isInitialized || !ct(t, i) || pe(t);
  a === !1 || s || t.tour.drive(e, !0);
}
function ce(t, e) {
  var n;
  return (n = O(t, e, "onElementMissing")) != null ? n : "stay";
}
function Ro(t, e) {
  var o;
  let n = t.state.activeIndex;
  if (!n) return;
  let r = t.config.steps || [];
  for (let i = n - 1; e === "previousAction" && i >= 0; i--) {
    let a = r[i];
    if (dt(a) && a.element && ((o = ut(a.element)) != null && o.isConnected)) {
      t.tour.drive(i);
      return;
    }
  }
  t.tour.drive(n - 1);
}
function Oo(t, e) {
  let { step: n } = e, { signal: r } = e.controller;
  if (!n.element) return;
  let o, i, a = !1, s = (v) => {
    window.clearTimeout(i), i = void 0, a = !1, t.ui.rebind(t, v), ln(t, e) || le(t);
  }, l = () => {
    let v = ut(n.element);
    if (!v || !v.isConnected) return !1;
    let y = t.state.activeElement;
    s(v);
    let h = O(t, n, "onElementReplaced");
    return h && v !== y && h(v, n, { ...W(t), signal: r }), !0;
  }, c = (v) => {
    a = !0, le(t);
    let y = ce(t, n);
    if (typeof y == "function") {
      y(v, n, { ...W(t), cause: "removed" });
      return;
    }
    y !== "stay" && Ro(t, y);
  }, u = () => {
    var h, g;
    o = void 0;
    let v = t.state.activeElement;
    if (r.aborted || !v || V(v)) return;
    if (v.isConnected) {
      (a || i !== void 0) && s(v);
      return;
    }
    if (We(t, e) || l() || a || i || ce(t, n) === "stay") return;
    let y = (g = (h = O(t, n, "waitForRemovedElement")) != null ? h : O(t, n, "waitForElement")) != null ? g : 0;
    if (y <= 0) {
      c(v);
      return;
    }
    Kt(t, "missing"), i = xn(y) ? -1 : window.setTimeout(() => {
      i = void 0, !(r.aborted || We(t, e) || l()) && c(v);
    }, y), Xn(t, n, t.state.activeIndex, v);
  }, f = () => {
    o === void 0 && (o = window.requestAnimationFrame(u));
  }, p = new MutationObserver(f);
  p.observe(document.documentElement, { childList: !0, subtree: !0 }), e.recheck = f, r.addEventListener("abort", () => {
    p.disconnect(), window.clearTimeout(i), o !== void 0 && window.cancelAnimationFrame(o);
  });
}
function Do(t, e) {
  if (!e) return !1;
  let n = t.composedPath();
  return n.length > 0 ? n.includes(e) : t.target instanceof Node && e.contains(t.target);
}
function Wo(t, e, n, r) {
  let { signal: o } = n.controller, { types: i, when: a } = me(e), s = () => zr(t, n.step) && qt(t), l = (h) => {
    let g = t.state.__advanceClick, S = h;
    return !g || S.detail < 2 || S.timeStamp - g.timeStamp > 500 ? !1 : Math.abs(S.clientX - g.clientX) < 8 && Math.abs(S.clientY - g.clientY) < 8;
  }, c = (h) => s() || l(h), u = (h) => {
    if (!a) return !0;
    let g = t.state.activeElement;
    return !!g && a(g, n.step, { ...W(t), event: h });
  }, f, p, v = (h) => {
    var g;
    f === h && (window.clearTimeout(p), f = void 0, p = void 0, De(n, !1), !o.aborted && (!t.consumed.has(h) && u(h) && (Nt(h.type) && (t.state.__advanceClick = h), r()), (g = n.recheck) == null || g.call(n)));
  }, y = (h) => {
    Do(h, t.state.activeElement) && (Nt(h.type) && c(h) || (f = h, De(n, !0), window.clearTimeout(p), p = window.setTimeout(() => v(h), 0)));
  };
  for (let h of i) window.addEventListener(h, y, { capture: !0, signal: o }), window.addEventListener(h, v, { signal: o });
  o.addEventListener("abort", () => window.clearTimeout(p));
}
let at;
function Fo(t, e) {
  let n = Hr(t, e, { drive: g, next: o, moveNext: i, movePrevious: a, close: () => M("close"), destroy: M, refreshPopover: y }), r = () => M("replaced", !1);
  function o() {
    let { element: m, step: x } = Ut(n), _ = Lo(n, x);
    if (!x || !_) {
      jt(x) || i();
      return;
    }
    nt(n, 1) && (n.state.__destroyReason = "done"), _(m, x, W(n));
  }
  function i() {
    let m = n.state.activeIndex, x = n.config.steps || [];
    if (m === void 0) return;
    let _ = m + 1;
    x[_] ? g(_) : M("done");
  }
  function a() {
    let m = n.state.activeIndex, x = n.config.steps || [];
    if (m === void 0) return;
    let _ = m - 1;
    x[_] ? g(_) : M("api");
  }
  function s(m) {
    if (!(n.config.steps || [])[m]) {
      M("api");
      return;
    }
    h(), g(m);
  }
  function l() {
    let m = n.state.__activation;
    !m || kt(n) || tn(n, m);
  }
  let c = /* @__PURE__ */ new WeakSet();
  function u(m, x) {
    var L;
    let { types: _ } = me(x);
    if (!(e.blocksInteraction && O(n, m, "disableActiveInteraction")) || !_.length || !_.every(Nt)) return;
    let $ = n.state.activeIndex, T = $ !== void 0 && ((L = n.config.steps) == null ? void 0 : L[$]) || m;
    if (c.has(T)) return;
    c.add(T);
    let N = $ === void 0 ? "The highlight" : `Step ${$ + 1}`;
    console.warn(`[driver.js] ${N} can't complete: disableActiveInteraction blocks its advanceOn events.`);
  }
  function f(m) {
    if (!ct(n, m)) return;
    let { step: x } = m;
    e.trackAllowed(n, x, m.controller.signal), Oo(n, m);
    let _ = un(n, x);
    u(x, _), _ && Wo(n, _, m, () => tn(n, m));
  }
  function p(m) {
    let x = n.state.__activation;
    x && (x.popoverPatch = m ? { ...x.popoverPatch, ...m } : void 0, y());
  }
  function v(m) {
    var _, $;
    let x = n.state.__activation;
    !x || (x.feedback || "") === m || (x.feedback = m, y(), e.announce(n, (($ = (_ = n.state.popover) == null ? void 0 : _.feedback) == null ? void 0 : $.textContent) || ""));
  }
  function y() {
    e.refreshPopover(n);
  }
  function h() {
    n.state.isInitialized || (at && at !== r && at(), at = r, n.state.isInitialized = !0, e.mount(n));
  }
  function g(m = 0, x = !1) {
    var N, L;
    Gt(n), n.state.__destroyReason = void 0;
    let _ = n.config.steps;
    if (!_) {
      console.error("No steps to drive through"), M("api");
      return;
    }
    if (!_[m]) {
      M("api");
      return;
    }
    let $ = _[m], T = (N = O(n, $, "waitForElement")) != null ? N : 0;
    if (!x && T > 0 && $.element && !ut($.element)) {
      ((L = Bt(n)) == null ? void 0 : L.index) === m ? Kt(n, "initial") : n.state.activeStep ? Kt(n, "next") : (e.endInitialWait(n), e.showInitialWait(n, m)), Bo(n, $, T, (E) => {
        E ? g(m, !0) : No(n, m);
      }), Xn(n, Ft(n, m), m);
      return;
    }
    if (e.endInitialWait(n), Bn(n, $)) {
      let E = n.state.activeIndex, D = typeof E == "number" && m < E ? -1 : 1;
      _[m + D] ? g(m + D) : D === 1 && M("done");
      return;
    }
    an(n, m, !1), S(Ft(n, m));
  }
  function S(m) {
    let x = on(n, m);
    e.highlight(n, m), f(x);
  }
  function I() {
    at === r && (at = void 0), e.detach(n), Gt(n), sn(n), e.unmount(n);
    let m = n.state;
    return n.state = {}, m;
  }
  function M(m, x = !0) {
    var U, K, Y, ft, Z, pt, vt, mt, ht, d;
    if (!n.state.isInitialized) return;
    m === "api" && (m = (U = n.state.__destroyReason) != null ? U : "api");
    let _ = !!n.state.__activeElement || !!n.state.__activeStep, $ = _ ? n.state.__activeElement : n.state.activeElement, T = (pt = (ft = (Y = n.state.__activeStep) != null ? Y : (K = Bt(n)) == null ? void 0 : K.step) != null ? ft : n.state.activeStep) != null ? pt : (Z = n.state.__activation) == null ? void 0 : Z.step, N = V($) ? void 0 : $, L = document.activeElement, E = !L || L === document.body || (vt = n.state.popover) != null && vt.wrapper.contains(L) ? n.state.__activeOnDestroyed : void 0, D = n.config.onDestroyStarted, z = (d = (mt = rt(n)) != null ? mt : n.state.activeStep) != null ? d : (ht = n.state.__activation) == null ? void 0 : ht.step;
    if (x && D && z) {
      n.state.__destroyReason = m, D(N, z, W(n, void 0, m));
      return;
    }
    let C = (T == null ? void 0 : T.onDeselected) || n.config.onDeselected, A = n.config.onDestroyed, F = I();
    T && (_ && C && C(N, T, W(n, F, m)), A == null || A(N, T, W(n, F, m))), E && e.restoreFocus(E);
  }
  let B = { isActive: () => n.state.isInitialized || !1, refresh: () => e.refresh(n), drive: (m = 0) => {
    h(), g(m);
  }, setConfig: (m) => re(n, m), setSteps: (m) => {
    n.state.isInitialized ? I() : n.state = {}, re(n, { ...n.config, steps: m });
  }, getConfig: ((m) => m ? n.config[m] : n.config), getState: (m) => m ? n.state[m] : n.state, getActiveIndex: () => n.state.activeIndex, isFirstStep: () => nt(n, -1), isLastStep: () => nt(n, 1), getActiveStep: () => n.state.activeStep, getActiveElement: () => n.state.activeElement, getPreviousElement: () => n.state.previousElement, getPreviousStep: () => n.state.previousStep, getNextStep: () => {
    let m = n.config.steps || [], x = n.state.activeIndex;
    if (x === void 0) return;
    let _ = Wt(n, x + 1, 1);
    return _ === void 0 ? void 0 : m[_];
  }, moveNext: i, movePrevious: a, moveTo: s, hasNextStep: () => n.state.activeIndex !== void 0 && !nt(n, 1), hasPreviousStep: () => n.state.activeIndex !== void 0 && !nt(n, -1), highlight: (m) => {
    h(), Gt(n), e.endInitialWait(n), n.state.__destroyReason = void 0, S(Io({ ...m, popover: m.popover ? { showButtons: [], showProgress: !1, progressText: "", ...m.popover } : void 0 }));
  }, updatePopover: p, advance: l, nudge: (m) => {
    typeof m == "object" && p(m), v(typeof m == "string" ? m : ""), e.nudge(n);
  }, destroy: () => {
    M("api", !1);
  } };
  return n.driver = B, B;
}
function Ko(t, e, n) {
  let r = t.state.__activation, o = () => !ct(t, r), i = t.state.__activeStep, a = t.state.__activeElement || (i ? void 0 : e), s = n.onHighlightStarted || t.config.onHighlightStarted, l = n.onHighlighted || t.config.onHighlighted, c = (i == null ? void 0 : i.onDeselected) || t.config.onDeselected, u = r == null ? void 0 : r.controller.signal, f = W(t);
  if (!(i && i !== n && c && (c(V(a) ? void 0 : a, i, f), o())) && !(s && (s(V(e) ? void 0 : e, n, { ...f, signal: u }), o()))) return t.state.previousStep = i, t.state.previousElement = a, t.state.activeStep = n, t.state.activeElement = e, (p) => {
    t.state.__previousStep = i, t.state.__previousElement = a, t.state.__activeStep = n, t.state.__activeElement = p, l && l(V(e) ? void 0 : p, n, { ...W(t), signal: u });
  };
}
function zo(t, e, n) {
  return (t.state.activeStep === e ? t.state.activeElement : void 0) || n;
}
const ue = { "aria-haspopup": "dialog", "aria-expanded": "true", "aria-controls": "driver-popover-content" }, zt = /* @__PURE__ */ new WeakSet();
function Ho(t) {
  if (!(Object.keys(ue).some((e) => t.hasAttribute(e)) && !zt.has(t))) {
    for (let [e, n] of Object.entries(ue)) t.setAttribute(e, n);
    zt.add(t);
  }
}
function qo(t) {
  if (zt.has(t)) {
    for (let [e, n] of Object.entries(ue)) t.getAttribute(e) === n && t.removeAttribute(e);
    zt.delete(t);
  }
}
function Gn() {
  let t = document.getElementById(ie);
  if (t) return t;
  let e = document.createElement("div");
  return e.id = ie, e.style.cssText = "width:0;height:0;pointer-events:none;opacity:0;position:fixed;top:50%;left:50%", document.body.appendChild(e), e;
}
function Vo(t, e) {
  let n = ut(e.element);
  n || (n = Gn()), jo(t, n, e);
}
function de(t, e) {
  let n = t.state.__resizeObserver;
  n == null || n.disconnect(), e && (n == null || n.observe(e));
}
function Jn(t) {
  var r, o;
  let e = t.state.__activeElement, n = t.state.__activeStep;
  if (!(!e || !n)) {
    if (qt(t)) {
      Rr(t), Ze(t);
      return;
    }
    (o = (r = t.state).__syncAllowedElements) == null || o.call(r), Yn(t, e), ye(t, e), Ze(t), jn(t, e, n);
  }
}
function Yn(t, e) {
  var r;
  let n = (r = t.state.popover) == null ? void 0 : r.wrapper;
  n && bn(n, e);
}
function jo(t, e, n) {
  de(t);
  let r = t.config.duration || 400, o = Date.now(), i = t.config.animate, a = Ko(t, e, n);
  if (!a) return;
  let s = t.state.previousElement || e, l = s !== e && i, c = !1;
  oo(t.state.popover);
  let u = () => {
    if (!Oe(t, u)) return;
    let p = Date.now() - o, v = r - p <= r / 2, y = zo(t, n, e);
    if (n.popover && v && !c && l && (se(t, y, n), c = !0), t.config.animate && p < r) go(t, p, r, s, y);
    else {
      if (ye(t, y), a(y), !Oe(t, u)) return;
      To(t, y, n);
      let h = Nr(t);
      de(t, y), h && Jn(t);
      return;
    }
    window.requestAnimationFrame(u);
  };
  Br(t, u), window.requestAnimationFrame(u), Ee(t);
  let f = O(t, n, "scrollIntoView");
  f !== !1 && hn(e, t.config.smoothScroll, typeof f == "object" ? f : void 0), !l && n.popover && se(t, e, n), ke(t), Zn(t, e, n);
}
const Ht = /* @__PURE__ */ new WeakMap();
function Uo(t, e) {
  var r;
  (r = Ht.get(t)) == null || r.disconnect();
  let n = new MutationObserver(() => {
    let o = e().filter((i) => !t.classList.contains(i));
    o.length > 0 && t.classList.add(...o);
  });
  n.observe(t, { attributes: !0, attributeFilter: ["class"] }), Ht.set(t, n);
}
function Xo(t) {
  var e;
  (e = Ht.get(t)) == null || e.disconnect(), Ht.delete(t), t.classList.remove("driver-active-element", "driver-no-interaction", Rt), qo(t);
}
function ke(t) {
  var n;
  let e = (n = t.state.__marked) == null ? void 0 : n.element;
  (/* @__PURE__ */ new Set([e, ...document.querySelectorAll(".driver-active-element")])).forEach((r) => {
    r && Xo(r);
  });
}
function Ee(t) {
  var n;
  let e = (n = t.state.__marked) == null ? void 0 : n.parent;
  (/* @__PURE__ */ new Set([e, ...document.querySelectorAll(".driver-active-element-parent")])).forEach((r) => {
    r == null || r.classList.remove("driver-active-element-parent", "driver-active-element-parent-no-scroll");
  });
}
function Zn(t, e, n) {
  document.body.classList.toggle(vn, !!O(t, n, "allowPageInteraction"));
  let r = O(t, n, "disableActiveInteraction") === !0;
  r && e.classList.add("driver-no-interaction");
  let o = e.parentElement, i = o && o !== document.body ? o : void 0;
  i && (i.classList.add("driver-active-element-parent"), qr(i) && i.classList.add("driver-active-element-parent-no-scroll")), t.state.__marked = { element: e, parent: i }, e.classList.add("driver-active-element"), V(e) || (Ho(e), e.classList.toggle(Rt, Ot(e)), Uo(e, () => ["driver-active-element", ...r ? ["driver-no-interaction"] : [], ...Ot(e) ? [Rt] : []]));
}
function Qn() {
  var t;
  (t = document.getElementById(ie)) == null || t.remove();
}
function Go(t) {
  Qn(), Ee(t), ke(t);
}
function Jo(t, e) {
  let n = t.state.activeStep;
  n && (Ee(t), ke(t), Zn(t, e, n), t.state.activeElement = e, t.state.__activeElement = e, de(t, e), Yn(t, e), ye(t, e), jn(t, e, n));
}
function tr(t, e) {
  let n = t.state.activeElement;
  return !V(n) && !!n && e.includes(n);
}
function Se(t, e) {
  var r;
  let n = (r = t.state.popover) == null ? void 0 : r.wrapper;
  return n && e.includes(n) ? "popover" : tr(t, e) ? "element" : t.ui.isAllowed(t, e) ? "allowed" : "outside";
}
function Yo(t) {
  let e = [];
  for (let n = t; n; ) e.push(n), n = n.parentNode || (n instanceof ShadowRoot ? n.host : null);
  return e;
}
const Zo = /* @__PURE__ */ new Set(["pointerdown", "mousedown", "pointerup", "mouseup"]), er = ["click", "auxclick", "contextmenu", "dblclick"];
function Qo(t) {
  if (t instanceof MouseEvent) return Zo.has(t.type) ? `press${t.button}` : er.includes(t.type) ? t.type : void 0;
}
function ti(t, e) {
  let { types: n, strict: r } = me(un(t, e));
  if (!(!r || !n.length)) return n.every(Nt) ? n : void 0;
}
function Yt(t, e) {
  let n = t.state.activeStep, r = Qo(e);
  if (!n || !r || !tr(t, e.composedPath())) return;
  if (t.ui.blocksInteraction && O(t, n, "disableActiveInteraction")) return "disabled";
  let o = ti(t, n);
  if (!(!o || o.some((i) => dn[i].includes(r)))) return "strict";
}
function Zt(t) {
  return t.isTrusted;
}
const ei = ["pointerdown", "mousedown", "touchstart"], ni = ["pointerup", "mouseup", "touchend"], ri = /* @__PURE__ */ new Set(["touchstart", "touchend"]), oi = /* @__PURE__ */ new Set(["pointerdown", "mousedown", "pointerup", "mouseup", "click"]);
function nr(t, e) {
  e.preventDefault(), e.stopImmediatePropagation(), t.consumed.add(e);
}
function Qt(t, e) {
  if (!t.ui.blocksInteraction || ve(t)) return;
  let n = e.composedPath();
  if (Se(t, n) !== "outside") return;
  let r = n[0];
  if (r === document.body || r === document.documentElement) return "root";
  let o = t.state.__overlaySvg;
  if (o && n.includes(o)) return "overlay";
}
function te(t) {
  oi.has(t.type) && t.preventDefault(), t.stopImmediatePropagation();
}
function ii(t, e) {
  if (!t.state.isInitialized) return;
  let n = t.state.activeStep, r = O(t, n, "onInteraction");
  if (!n || !r || e.type === "auxclick" && e.button === 2) return;
  let o = Se(t, e.composedPath());
  if (o === "popover") return;
  let i = t.state.activeElement;
  r(V(i) ? void 0 : i, n, { ...W(t), event: e, region: o }) === !1 && nr(t, e);
}
function si(t) {
  let e = new AbortController(), n = !1, r = (s) => {
    !t.state.isInitialized || !Zt(s) || (n = !!Qt(t, s), (n || Yt(t, s)) && te(s));
  }, o = (s) => {
    !t.state.isInitialized || !Zt(s) || (n && Qt(t, s) || Yt(t, s)) && te(s);
  }, i = (s) => {
    if (ii(t, s), !t.state.isInitialized || t.consumed.has(s) || !Zt(s)) return;
    let l = s.type === "dblclick" || s.type === "auxclick" && s.button === 2;
    if (n && Qt(t, s) === "root") {
      te(s), dt(t.state.activeStep) && !l && t.ui.nudge(t);
      return;
    }
    let c = Yt(t, s);
    c && (nr(t, s), c === "strict" && !l && t.ui.nudge(t));
  }, a = (s, l) => {
    window.addEventListener(s, l, { capture: !0, passive: ri.has(s) || void 0, signal: e.signal });
  };
  return ei.forEach((s) => a(s, r)), ni.forEach((s) => a(s, o)), er.forEach((s) => a(s, i)), () => e.abort();
}
function ai(t, e) {
  let n = Se(t, e);
  return n === "element" || n === "allowed" || n === "outside" && ve(t);
}
function rr(t, e) {
  return to(e[0]) && ai(t, e);
}
function or(t) {
  return rr(t, Yo(document.activeElement));
}
function Q(t) {
  return t.code || t.key;
}
function Ce(t) {
  let e = t.state.__handledKeys;
  return e || (e = /* @__PURE__ */ new Set(), t.state.__handledKeys = e), e;
}
function ir(t, e) {
  let n = t.state.__pressedKeys, r = Q(e);
  return n != null && n.has(r) ? n.get(r) !== t.state.__activation : e.repeat;
}
function li(t) {
  let e = new AbortController(), n = /* @__PURE__ */ new Map();
  t.state.__pressedKeys = n;
  let r = (o) => {
    var s;
    let i = o;
    i.type === "keydown" && !i.repeat && n.set(Q(i), t.state.__activation);
    let a = (s = t.state.popover) == null ? void 0 : s.wrapper;
    a && i.composedPath().includes(a) && ir(t, i) && i.preventDefault();
  };
  return ["keydown", "keypress", "keyup"].forEach((o) => window.addEventListener(o, r, { capture: !0, signal: e.signal })), window.addEventListener("blur", () => {
    t.state.__widgetKey = void 0, n.clear();
  }, { signal: e.signal }), () => e.abort();
}
function xt(t) {
  let e = t.state.__resizeTimeout;
  e && window.cancelAnimationFrame(e), t.state.__resizeTimeout = window.requestAnimationFrame(() => Jn(t));
}
function ci(t) {
  var n;
  let e = (n = t.state.__activeElement) == null ? void 0 : n.getBoundingClientRect();
  !e || e.width === 0 && e.height === 0 || xt(t);
}
function ui(t, e) {
  var s, l, c;
  if (!t.state.isInitialized || !(e.key === "Tab" || e.keyCode === 9) || ve(t)) return;
  let n = t.state.__activeElement, r = (s = t.state.popover) == null ? void 0 : s.wrapper, o = [...new Set(mn([...r ? [r] : [], ...n ? [n] : [], ...Array.from(document.querySelectorAll(`.${lt}`))]))], i = o[0], a = o[o.length - 1];
  e.preventDefault(), e.shiftKey ? (l = o[o.indexOf(document.activeElement) - 1] || a) == null || l.focus() : (c = o[o.indexOf(document.activeElement) + 1] || i) == null || c.focus();
}
function di(t, e) {
  Ce(t).add(Q(e)), (rr(t, e.composedPath()) || or(t)) && (t.state.__widgetKey = Q(e));
}
function fi(t, e) {
  let n = Q(e);
  !e.defaultPrevented && t.state.__widgetKey !== n && Ce(t).delete(n);
}
function pi(t, e) {
  var i, a;
  let n = (i = t.config.allowKeyboardControl) != null ? i : !0, r = Ce(t).delete(Q(e)), o = ir(t, e);
  (a = t.state.__pressedKeys) == null || a.delete(Q(e)), t.state.__widgetKey === Q(e) && (t.state.__widgetKey = void 0), !(!n || r || o || or(t)) && (e.key === "Escape" ? t.tour.escape() : e.key === "ArrowRight" ? t.tour.arrowRight() : e.key === "ArrowLeft" && t.tour.arrowLeft());
}
function vi(t) {
  if (t.state.__events) return;
  let e = (c) => pi(t, c), n = (c) => {
    fi(t, c), ui(t, c);
  }, r = (c) => di(t, c), o = () => xt(t), i = (c) => {
    var u;
    c.target instanceof Node && ((u = t.state.popover) != null && u.wrapper.contains(c.target)) || xt(t);
  };
  t.state.__events = { onKeyup: e, onKeydown: n, onKeydownCapture: r, onResize: o, onScroll: i }, typeof ResizeObserver < "u" && (t.state.__resizeObserver = new ResizeObserver(() => ci(t)));
  let a = new MutationObserver(() => xt(t));
  a.observe(document.documentElement, { attributes: !0, attributeFilter: ["open"], subtree: !0 }), t.state.__openObserver = a;
  let s = si(t), l = li(t);
  t.state.__teardownGate = () => {
    s(), l();
  }, window.addEventListener("keydown", r, !0), window.addEventListener("keyup", e, !1), window.addEventListener("keydown", n, !1), window.addEventListener("resize", o), window.addEventListener("scroll", i, !0), document.addEventListener("close", o, !0);
}
function mi(t) {
  var n, r, o, i;
  let e = t.state.__events;
  e && (window.removeEventListener("keyup", e.onKeyup), window.removeEventListener("keydown", e.onKeydown), window.removeEventListener("keydown", e.onKeydownCapture, !0), (r = (n = t.state).__teardownGate) == null || r.call(n), (o = t.state.__resizeObserver) == null || o.disconnect(), (i = t.state.__openObserver) == null || i.disconnect(), window.removeEventListener("resize", e.onResize), document.removeEventListener("close", e.onResize, !0), window.removeEventListener("scroll", e.onScroll, !0));
}
function sr(t) {
  var n, r;
  let e = (r = (n = t.state.__activation) == null ? void 0 : n.step) != null ? r : rt(t);
  return !kt(t) && !dt(e);
}
function Le(t) {
  var n;
  let e = t.state.__activation;
  return dt((n = e == null ? void 0 : e.step) != null ? n : rt(t)) ? (!(e && cn(t, e.step)) && !kt(t) && t.ui.nudge(t), !0) : !1;
}
function ar(t, e) {
  if (e === "previous" && kt(t) || e === "next" && !sr(t)) return !1;
  let n = Kn(t, rt(t));
  return n.showButtons.includes(e) && !n.disableButtons.includes(e);
}
function lr(t, e = "close") {
  t.config.allowClose && t.tour.destroy(e);
}
function hi(t) {
  Kn(t, rt(t)).disableButtons.includes("close") || lr(t, "escape");
}
function gi(t) {
  Le(t) || t.tour.next();
}
function cr(t) {
  let { element: e, step: n } = Ut(t), r = Nn(t, n);
  if (!n || !r) {
    jt(n) || t.tour.movePrevious();
    return;
  }
  r(e, n, W(t));
}
function wi(t) {
  var n;
  let e = t.config.overlayClickBehavior;
  if (!(typeof e != "function" && e !== "none" && Le(t))) {
    if (t.config.allowClose && e === "close") {
      t.tour.destroy("overlay");
      return;
    }
    if (typeof e == "function") {
      t.state.__destroyReason = "overlay";
      let r = (n = rt(t)) != null ? n : t.state.activeStep;
      r && e(t.state.__activeElement, r, W(t));
      return;
    }
    e === "nextStep" && sr(t) && t.tour.next();
  }
}
function yi(t) {
  let e = t.state.activeIndex;
  qt(t) || e === void 0 || !t.state.__activeStep || !(t.config.steps || [])[e - 1] || !ar(t, "previous") || cr(t);
}
function bi(t) {
  let e = t.state.activeIndex !== void 0 && !!rt(t);
  qt(t) || !e || Le(t) || !ar(t, "next") || t.tour.next();
}
function xi(t) {
  return { pressNext: () => gi(t), previous: () => cr(t), requestClose: () => lr(t), overlayClick: () => wi(t), escape: () => hi(t), arrowLeft: () => yi(t), arrowRight: () => bi(t) };
}
const fe = "driver-popover-nudge", $t = /* @__PURE__ */ new WeakMap();
function _i() {
  let t = getComputedStyle(document.documentElement).getPropertyValue("--driver-nudge-duration").trim(), e = parseFloat(t);
  return Number.isNaN(e) ? 500 : t.endsWith("ms") || !t.endsWith("s") ? e : e * 1e3;
}
function ki(t, e) {
  window.clearTimeout($t.get(t));
  let n = () => {
    window.clearTimeout($t.get(t)), $t.delete(t), t.removeEventListener("animationend", r), e();
  }, r = (o) => {
    let i = o.animationName;
    i && !i.startsWith("driver-nudge") || n();
  };
  t.addEventListener("animationend", r), $t.set(t, window.setTimeout(n, _i() + 150));
}
function Ei(t) {
  t.classList.remove(fe), t.offsetWidth, t.classList.add(fe);
}
function Si(t) {
  var n;
  let e = (n = t.state.popover) == null ? void 0 : n.wrapper;
  !t.state.isInitialized || !e || !e.isConnected || e.style.display === "none" || (Ei(e), ki(e, () => e.classList.remove(fe)));
}
function Ci(t) {
  document.body.classList.add("driver-active", t.config.animate ? "driver-fade" : "driver-simple"), t.config.allowScroll || document.body.classList.add("driver-no-scroll"), document.body.style.setProperty("--driver-animation-duration", `${t.config.duration || 400}ms`), vi(t), So(t);
}
function Li() {
  document.body.classList.remove("driver-active", "driver-fade", "driver-simple", "driver-no-scroll", vn), document.body.style.removeProperty("--driver-animation-duration");
}
function Ai(t) {
  mi(t), Co(t), we(t.state.popover), Go(t), ko(t);
}
function $i(t, e) {
  let n = Ft(t, e);
  if (!n.popover) return;
  let r = Gn();
  an(t, e, !0), on(t, n, { element: r, index: e }), se(t, r, n), Kt(t, "initial");
}
function Ii(t) {
  Wr(t) && (we(t.state.popover), t.state.popover = void 0, Qn());
}
function Mi(t) {
  let e = t.state.__activation;
  if (!e) return;
  let n = t.state.popover, { element: r, step: o } = Ut(t);
  if (!n || !r || o !== e.step || n.wrapper.style.display === "none" || !n.wrapper.isConnected) return;
  let i = ae(n);
  Vn(t, r, e.step), xe(t, ae(n).filter((a, s) => a && a !== i[s]).join(". "));
}
const Ti = { blocksInteraction: !0, controls: xi, mount: Ci, detach: Li, unmount: Ai, highlight: Vo, rebind: Jo, refresh: xt, trackAllowed: Eo, isAllowed: (t, e) => e.some((n) => n instanceof Element && n.classList.contains("driver-allowed-element")), showWaiting: Un, hideWaiting: Po, showInitialWait: $i, endInitialWait: Ii, refreshPopover: Mi, nudge: Si, announce: xe, restoreFocus: (t) => t.focus() };
function Pi(t = {}) {
  return Fo(t, Ti);
}
const Bi = {
  top: "top",
  right: "right",
  bottom: "bottom",
  left: "left"
};
function Ni(t, e) {
  var n;
  switch (t.type) {
    case "text": {
      const r = document.createElement("p");
      return r.className = "taplu-block taplu-block-text", r.textContent = t.text, r;
    }
    case "image": {
      const r = document.createElement("img");
      return r.className = "taplu-block taplu-block-image", r.src = t.src, r.alt = (n = t.alt) != null ? n : "", r.loading = "lazy", r;
    }
    case "video": {
      const r = document.createElement("video");
      return r.className = "taplu-block taplu-block-video", r.src = t.src, r.controls = !0, r.playsInline = !0, r;
    }
    case "html": {
      if (!e) return null;
      const r = document.createElement("div");
      return r.className = "taplu-block taplu-block-html", r.innerHTML = t.html, r;
    }
    default:
      return null;
  }
}
function Ri(t, e, n) {
  var i;
  const r = t.wrapper.querySelector(".taplu-blocks");
  if (r == null || r.remove(), !e || e.length === 0) return;
  const o = document.createElement("div");
  o.className = "taplu-blocks";
  for (const a of e) {
    const s = Ni(a, n);
    s && o.appendChild(s);
  }
  o.childElementCount !== 0 && ((i = t.footer) != null && i.parentElement ? t.footer.parentElement.insertBefore(o, t.footer) : t.wrapper.appendChild(o));
}
function Oi(t = {}) {
  const e = t.allowHtml === !0;
  let n = null, r = null, o = null;
  function i() {
    return { ...t.theme, ...o == null ? void 0 : o.theme };
  }
  function a() {
    var u;
    return (u = r == null ? void 0 : r.step.allow) != null ? u : {};
  }
  function s() {
    return n || (n = Pi({ steps: [], animate: !0, duration: 220, showButtons: [] })), n;
  }
  function l(u) {
    var p;
    if (!o || u !== "outside") return;
    const f = (p = a().clickOutside) != null ? p : "ignore";
    if (f === "block") return !1;
    if (f === "skip")
      return o.onSkip(), !1;
  }
  function c(u) {
    var B, m, x, _, $, T, N, L, E;
    const f = u.step, p = (B = f.content) != null ? B : {}, v = (m = o == null ? void 0 : o.index) != null ? m : 0, y = (x = o == null ? void 0 : o.total) != null ? x : 1, h = v >= y - 1, g = (_ = f.allow) != null ? _ : {}, S = ($ = f.advance) != null ? $ : { mode: "click" }, I = [];
    g.previous !== !1 && v > 0 && I.push("previous"), S.mode !== "action" && I.push("next"), g.close !== !1 && I.push("close");
    const M = {
      title: p.title,
      description: p.body,
      side: (N = Bi[(T = f.placement) != null ? T : "auto"]) != null ? N : void 0,
      align: "center",
      showButtons: I,
      showProgress: y > 1,
      progressText: y > 1 ? `${v + 1} / ${y}` : "",
      nextBtnText: h ? "完成" : "下一步",
      prevBtnText: "上一步",
      closeBtnLabel: "关闭",
      onNextClick: () => o == null ? void 0 : o.onNext(),
      onPrevClick: () => o == null ? void 0 : o.onPrev(),
      onCloseClick: () => o == null ? void 0 : o.onClose(),
      onPopoverRender: (D) => Ri(D, p.blocks, e)
    };
    return {
      element: (L = u.element) != null ? L : void 0,
      popover: M,
      disableActiveInteraction: !1,
      scrollIntoView: ((E = f.highlight) == null ? void 0 : E.scrollIntoView) !== !1,
      data: { stepId: f.id, hitLevel: u.hitLevel }
    };
  }
  return {
    mount() {
      s();
    },
    show(u, f) {
      var I, M, B, m, x, _, $, T, N;
      r = u, o = f;
      const p = s(), v = u.step, y = (I = v.highlight) != null ? I : {}, h = (M = v.allow) != null ? M : {}, g = i(), S = {
        animate: !0,
        duration: 220,
        smoothScroll: !0,
        allowClose: h.close !== !1,
        allowScroll: !1,
        allowKeyboardControl: h.keyboard !== !1,
        overlayColor: (m = (B = y.maskColor) != null ? B : g.overlayColor) != null ? m : "rgb(9, 16, 29)",
        // driver.js 仅支持遮罩整体透明度，mask:false 时置为 0
        overlayOpacity: y.mask === !1 ? 0 : (x = g.overlayOpacity) != null ? x : 0.6,
        stagePadding: ($ = (_ = y.padding) != null ? _ : g.stagePadding) != null ? $ : 8,
        stageRadius: (N = (T = y.radius) != null ? T : g.stageRadius) != null ? N : 12,
        overlayClickBehavior: "none",
        showButtons: [],
        onInteraction: (L, E, D) => l(D.region),
        onDestroyed: () => {
          r = null;
        }
      };
      p.setConfig(S), p.highlight(c(u));
    },
    hide() {
      n != null && n.isActive() && n.destroy(), r = null;
    },
    destroy() {
      n != null && n.isActive() && n.destroy(), n = null, r = null, o = null;
    },
    /** 超时提醒之类的小气泡提示 */
    nudge(u) {
      n != null && n.isActive() && n.nudge(u);
    },
    /** 宿主布局变化（比如侧栏展开）后重新定位气泡 */
    refresh() {
      n != null && n.isActive() && n.refresh();
    }
  };
}
const Di = 1800 * 1e3, It = 50;
function Wi() {
  const t = /* @__PURE__ */ new Map();
  return {
    getItem: (e) => {
      var n;
      return (n = t.get(e)) != null ? n : null;
    },
    setItem: (e, n) => {
      t.set(e, n);
    },
    removeItem: (e) => {
      t.delete(e);
    }
  };
}
function Fi(t) {
  if (t) return t;
  try {
    if (typeof window != "undefined" && window.sessionStorage) {
      const e = "taplu:probe";
      return window.sessionStorage.setItem(e, "1"), window.sessionStorage.removeItem(e), window.sessionStorage;
    }
  } catch {
  }
  return Wi();
}
function as(t = {}) {
  var c, u, f;
  const e = Fi(t.storage), n = (c = t.keyPrefix) != null ? c : "taplu:", r = (u = t.ttlMs) != null ? u : Di, o = `${n}progress`, i = /* @__PURE__ */ new Map();
  for (const p of (f = t.flows) != null ? f : []) i.set(p.key, p);
  function a() {
    try {
      const p = e.getItem(o);
      if (!p) return { v: 1, progress: {}, misses: [], hits: [] };
      const v = JSON.parse(p);
      return !v || typeof v != "object" || !v.progress ? { v: 1, progress: {}, misses: [], hits: [] } : {
        v: 1,
        progress: v.progress,
        misses: Array.isArray(v.misses) ? v.misses : [],
        hits: Array.isArray(v.hits) ? v.hits : []
      };
    } catch {
      return { v: 1, progress: {}, misses: [], hits: [] };
    }
  }
  function s(p) {
    try {
      e.setItem(o, JSON.stringify(p));
    } catch {
    }
  }
  function l(p) {
    return !p || r > 0 && Date.now() - p.updatedAt > r ? null : p;
  }
  return {
    loadFlow(p) {
      var v;
      return (v = i.get(p)) != null ? v : null;
    },
    getProgress(p) {
      return l(a().progress[p]);
    },
    saveProgress(p) {
      const v = a();
      v.progress[p.flowKey] = p, s(v);
    },
    reportMiss(p) {
      const v = a();
      v.misses.push(p), v.misses.length > It && v.misses.splice(0, v.misses.length - It), s(v);
    },
    reportHit(p) {
      const v = a();
      v.hits.push(p), v.hits.length > It && v.hits.splice(0, v.hits.length - It), s(v);
    },
    get misses() {
      return a().misses;
    },
    get hits() {
      return a().hits;
    },
    addFlow(p) {
      i.set(p.key, p);
    }
  };
}
const Ki = 200;
function zi() {
  const t = /* @__PURE__ */ new Map();
  return {
    getItem: (e) => {
      var n;
      return (n = t.get(e)) != null ? n : null;
    },
    setItem: (e, n) => {
      t.set(e, n);
    },
    removeItem: (e) => {
      t.delete(e);
    }
  };
}
function Hi(t) {
  if (t) return t;
  try {
    if (typeof window != "undefined" && window.localStorage) {
      const e = "taplu:probe";
      return window.localStorage.setItem(e, "1"), window.localStorage.removeItem(e), window.localStorage;
    }
  } catch {
  }
  return zi();
}
const Mt = { v: 1, progress: {}, misses: [], hits: [] };
function ls(t = {}) {
  var f, p, v, y;
  const e = Hi(t.storage), n = (f = t.keyPrefix) != null ? f : "taplu:local:", r = (p = t.ttlMs) != null ? p : 0, o = t.resetOnVersionChange !== !1, i = (v = t.maxReports) != null ? v : Ki, a = `${n}data`, s = /* @__PURE__ */ new Map();
  for (const h of (y = t.flows) != null ? y : []) s.set(h.key, h);
  function l() {
    try {
      const h = e.getItem(a);
      if (!h) return { ...Mt, progress: {}, misses: [], hits: [] };
      const g = JSON.parse(h);
      return !g || typeof g != "object" || !g.progress ? { ...Mt, progress: {}, misses: [], hits: [] } : {
        v: 1,
        progress: g.progress,
        misses: Array.isArray(g.misses) ? g.misses : [],
        hits: Array.isArray(g.hits) ? g.hits : []
      };
    } catch {
      return { ...Mt, progress: {}, misses: [], hits: [] };
    }
  }
  function c(h) {
    try {
      e.setItem(a, JSON.stringify(h));
    } catch {
    }
  }
  function u(h) {
    if (!h || r > 0 && Date.now() - h.updatedAt > r) return null;
    const g = s.get(h.flowKey);
    return g && o && h.flowVersion !== g.version ? null : h;
  }
  return {
    loadFlow(h) {
      var g;
      return (g = s.get(h)) != null ? g : null;
    },
    getProgress(h) {
      return u(l().progress[h]);
    },
    saveProgress(h) {
      const g = l();
      g.progress[h.flowKey] = h, c(g);
    },
    reportMiss(h) {
      const g = l();
      g.misses.push(h), g.misses.length > i && g.misses.splice(0, g.misses.length - i), c(g);
    },
    reportHit(h) {
      const g = l();
      g.hits.push(h), g.hits.length > i && g.hits.splice(0, g.hits.length - i), c(g);
    },
    get misses() {
      return l().misses;
    },
    get hits() {
      return l().hits;
    },
    addFlow(h) {
      s.set(h.key, h);
    },
    reset(h) {
      if (!h) {
        c({ ...Mt, progress: {}, misses: [], hits: [] });
        return;
      }
      const g = l();
      delete g.progress[h], c(g);
    }
  };
}
function qi(t) {
  return t.replace(/\/+$/, "");
}
function cs(t) {
  var a;
  const e = qi(t.baseUrl), n = (a = t.fetch) != null ? a : ((s, l) => {
    const c = globalThis.fetch;
    return c ? c(s, l) : Promise.reject(new Error("当前环境没有 fetch，请通过 options.fetch 注入"));
  });
  function r(s) {
    return {
      accept: "application/json",
      ...s ? { "content-type": "application/json" } : {},
      ...t.headers
    };
  }
  async function o(s) {
    var l;
    try {
      const c = await n(`${e}${s}`, {
        method: "GET",
        headers: r(!1),
        credentials: (l = t.credentials) != null ? l : "same-origin"
      });
      return c.ok ? await c.json() : null;
    } catch {
      return null;
    }
  }
  async function i(s, l) {
    var c;
    try {
      await n(`${e}${s}`, {
        method: "POST",
        headers: r(!0),
        credentials: (c = t.credentials) != null ? c : "same-origin",
        body: JSON.stringify(l)
      });
    } catch {
    }
  }
  return {
    async loadFlow(s) {
      return o(`/flows/${encodeURIComponent(s)}`);
    },
    async listFlows(s) {
      const l = s ? `?page=${encodeURIComponent(s)}` : "", c = await o(`/flows${l}`);
      return c && Array.isArray(c.flows) ? c.flows : [];
    },
    async getProgress(s) {
      return o(`/progress/${encodeURIComponent(s)}`);
    },
    async saveProgress(s) {
      await i("/progress", s);
    },
    async reportMiss(s) {
      await i("/miss", s);
    },
    async reportHit(s) {
      await i("/hit", s);
    }
  };
}
function us() {
  const t = () => typeof window == "undefined" || !window.location ? "" : `${window.location.pathname}${window.location.search}`;
  return {
    getRoute: t,
    onChange(e) {
      if (typeof window == "undefined") return () => {
      };
      const n = () => e(t());
      return window.addEventListener("popstate", n), window.addEventListener("hashchange", n), () => {
        window.removeEventListener("popstate", n), window.removeEventListener("hashchange", n);
      };
    }
  };
}
function ds(t) {
  const e = /* @__PURE__ */ new Set();
  return {
    getRoute: () => t,
    onChange(n) {
      return e.add(n), () => e.delete(n);
    }
  };
}
const Vi = {
  attr: 100,
  id: 80,
  name: 70,
  text: 60,
  path: 30,
  css: 25
}, ji = 40, Ui = 160, ur = (t) => (t != null ? t : "").replace(/\s+/g, " ").trim();
function Xi(t) {
  var n;
  let e = "";
  for (const r of Array.from(t.childNodes))
    r.nodeType === 3 && (e += (n = r.nodeValue) != null ? n : "");
  return ur(e);
}
function Ae(t) {
  return !!(!t || /[:\s[\](){}'"\\]/.test(t) || /\d{6,}/.test(t) || /^(el|rc|mui|ant|vue|radix|headlessui|ember|react)-?[a-z]*-?\d/i.test(t) || /^[a-z]?\d+$/i.test(t));
}
function en(t, e) {
  const n = [];
  let r = t;
  for (; r && r !== e; ) {
    const o = r.tagName.toLowerCase();
    if (o === "html" || o === "body") break;
    const i = r.parentElement, s = (i ? Array.from(i.children).filter((c) => c.tagName === (r == null ? void 0 : r.tagName)) : [r]).indexOf(r) + 1;
    n.unshift(`${o}:nth-of-type(${s})`);
    const l = i == null ? void 0 : i.getAttribute("id");
    if (l && !Ae(l)) {
      n.unshift(`#${l}`);
      break;
    }
    r = i;
  }
  return n.length > 0 ? n.join(" > ") : null;
}
function Gi(t, e, n) {
  let r;
  try {
    r = rn(t, n);
  } catch {
    return { usable: !1, unique: !1 };
  }
  return r.includes(e) ? { usable: !0, unique: r.length === 1 } : { usable: !1, unique: !1 };
}
function dr(t, e = {}) {
  var h, g;
  const n = (h = e.root) != null ? h : t.ownerDocument, r = (g = e.maxTextLength) != null ? g : ji, o = { ...Vi, ...e.weights }, i = [], a = [], s = (S, I) => {
    if (!I) return;
    const M = { kind: S, expr: I, weight: o[S] }, B = Gi(M, t, n);
    B.usable && (i.some((m) => m.kind === S && m.expr === I) || (i.push(M), a.push(B.unique)));
  }, l = t.getAttribute("data-guide");
  l && s("attr", `data-guide="${l}"`);
  const c = t.getAttribute("id");
  c && !Ae(c) && s("id", c);
  const u = t.getAttribute("name");
  u && s("name", u);
  const f = Xi(t);
  if (f && f.length <= r && s("text", f), e.includePath !== !1) {
    const S = en(t, n);
    S && s("path", S);
  }
  if (i.length === 0) {
    const S = en(t, n);
    S && i.push({ kind: "path", expr: S, weight: o.path });
  }
  const p = { candidates: i }, v = ur(t.outerHTML).slice(0, Ui);
  v && (p.snapshot = v);
  const y = { tag: t.tagName.toLowerCase() };
  return f && f.length <= r && (y.textIncludes = f), p.expect = y, i.length > 0 && a.every(Boolean) && (p.match = { min: 1, max: 1 }), p;
}
function fs(t, e = {}, n = {}) {
  return { ...{
    id: Ji(t),
    target: dr(t, n),
    placement: "auto",
    content: { title: "", body: "" }
  }, ...e };
}
function Ji(t) {
  const e = t.getAttribute("data-guide");
  if (e) return e.replace(/[^\w-]+/g, "-");
  const n = t.getAttribute("id");
  return n && !Ae(n) ? n.replace(/[^\w-]+/g, "-") : t.tagName.toLowerCase();
}
let tt = null;
function ps() {
  return tt !== null;
}
const nn = "taplu-picker-style", Yi = "var(--taplu-primary, #2563eb)", Zi = "点击要高亮的锚点元素；按住 Alt 选择具体子元素；Esc 取消", Qi = `
[data-taplu-picker] { box-sizing: border-box; }
[data-taplu-picker="box"] {
  position: fixed; left: 0; top: 0; width: 0; height: 0;
  pointer-events: none; z-index: 2147483000;
  border: 2px solid ${Yi}; border-radius: 6px;
  background: rgba(37, 99, 235, 0.12);
  box-shadow: 0 0 0 200vmax rgba(15, 23, 42, 0.18);
  transition: left 60ms linear, top 60ms linear, width 60ms linear, height 60ms linear;
}
[data-taplu-picker="hint"] {
  position: fixed; left: 50%; top: 16px; transform: translateX(-50%);
  pointer-events: none; z-index: 2147483001;
  display: flex; align-items: center; gap: 8px;
  padding: 8px 14px; border-radius: 999px;
  background: rgba(15, 23, 42, 0.92); color: #f8fafc;
  font: 500 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
  box-shadow: 0 6px 24px rgba(15, 23, 42, 0.28);
  max-width: min(90vw, 560px);
}
[data-taplu-picker="hint"] code {
  font: 600 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #93c5fd; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
`;
function ts(t) {
  var n;
  if (t.getElementById(nn)) return;
  const e = t.createElement("style");
  e.id = nn, e.textContent = Qi, ((n = t.head) != null ? n : t.documentElement).appendChild(e);
}
function vs(t = {}) {
  var $, T, N, L, E, D, z;
  const e = ($ = t.doc) != null ? $ : typeof document == "undefined" ? null : document;
  if (!e) return Promise.resolve(null);
  tt == null || tt(), ts(e);
  const n = (N = (T = e.defaultView) == null ? void 0 : T.Element) != null ? N : Element, r = (C) => C && C instanceof n ? C : null, o = e.createElement("div");
  o.setAttribute("data-taplu-picker", "box");
  const i = e.createElement("div");
  i.setAttribute("data-taplu-picker", "hint"), i.textContent = (L = t.hint) != null ? L : Zi;
  const a = e.createElement("code");
  i.appendChild(a);
  const s = (E = e.body) != null ? E : e.documentElement;
  s.appendChild(o), s.appendChild(i);
  let l = null, c = !1, u = () => {
  };
  const f = new Promise((C) => {
    u = C;
  }), p = e.documentElement.style.cursor;
  e.documentElement.style.cursor = "crosshair";
  const v = (C) => {
    var A;
    return ((A = r(C)) == null ? void 0 : A.closest("[data-taplu-picker]")) !== null;
  }, y = (C) => {
    if (!C) {
      o.style.width = "0px", o.style.height = "0px", a.textContent = "";
      return;
    }
    const A = C.getBoundingClientRect();
    o.style.left = `${Math.round(A.left)}px`, o.style.top = `${Math.round(A.top)}px`, o.style.width = `${Math.round(A.width)}px`, o.style.height = `${Math.round(A.height)}px`, a.textContent = `已选：${rs(C)}`;
  }, h = (C) => {
    var F;
    if (v(C.target)) return;
    const A = r(C.target);
    A !== l && (l = A, y(A), (F = t.onHover) == null || F.call(t, A));
  }, g = () => y(l), S = (C) => {
    var U;
    if (v(C.target)) return;
    C.preventDefault(), C.stopPropagation();
    const A = (U = r(C.target)) != null ? U : l;
    if (!A) return;
    const F = ns(A, { escalate: !C.altKey });
    x({ element: F, target: dr(F, t) });
  }, I = (C) => {
    C.key === "Escape" && (C.preventDefault(), C.stopPropagation(), x(null));
  }, M = (C) => {
    C.preventDefault(), x(null);
  }, B = () => {
    var C, A;
    e.removeEventListener("mousemove", h, !0), e.removeEventListener("click", S, !0), e.removeEventListener("contextmenu", M, !0), e.removeEventListener("scroll", g, !0), e.removeEventListener("keydown", I, !0), (C = e.defaultView) == null || C.removeEventListener("resize", g), (A = t.signal) == null || A.removeEventListener("abort", m), e.documentElement.style.cursor = p, o.remove(), i.remove(), l = null, tt === _ && (tt = null);
  };
  function m() {
    x(null);
  }
  function x(C) {
    c || (c = !0, B(), u(C));
  }
  const _ = () => x(null);
  return tt = _, e.addEventListener("mousemove", h, !0), e.addEventListener("click", S, !0), e.addEventListener("contextmenu", M, !0), e.addEventListener("scroll", g, !0), e.addEventListener("keydown", I, !0), (D = e.defaultView) == null || D.addEventListener("resize", g), (z = t.signal) == null || z.addEventListener("abort", m), f;
}
const es = 4;
function ns(t, e = {}) {
  var o;
  if (e.escalate === !1 || t.getAttribute("data-guide")) return t;
  const n = (o = e.maxDepth) != null ? o : es;
  let r = t.parentElement;
  for (let i = 0; r && i < n; i += 1) {
    if (r.getAttribute("data-guide")) return r;
    r = r.parentElement;
  }
  return t;
}
function rs(t) {
  var i;
  const e = t.tagName.toLowerCase(), n = t.getAttribute("id");
  if (n) return `${e}#${n}`;
  const r = t.getAttribute("data-guide");
  if (r) return `${e}[data-guide="${r}"]`;
  const o = ((i = t.textContent) != null ? i : "").replace(/\s+/g, " ").trim();
  return o.length > 0 && o.length <= 20 ? `${e}「${o}」` : e;
}
function os(t, e) {
  return {
    flowKey: t,
    stepId: e,
    samples: 0,
    fresh: 0,
    degraded: 0,
    missed: 0,
    worstLevel: 0,
    lastAt: 0
  };
}
function ms(t, e = {}) {
  var a;
  const n = /* @__PURE__ */ new Map(), r = (s, l) => {
    const c = `${s}\0${l}`, u = n.get(c);
    if (u) return u;
    const f = os(s, l);
    return n.set(c, f), f;
  };
  for (const s of t) {
    const l = r(s.flowKey, s.stepId);
    l.samples += 1, l.lastAt = Math.max(l.lastAt, s.at), s.hitLevel < 0 ? l.missed += 1 : s.hitLevel === 0 ? l.fresh += 1 : l.degraded += 1, l.samples === 1 ? l.worstLevel = s.hitLevel : s.hitLevel < 0 ? l.worstLevel = -1 : l.worstLevel >= 0 && (l.worstLevel = Math.max(l.worstLevel, s.hitLevel));
  }
  const o = [...n.values()].filter((s) => {
    var l;
    return !(s.samples < ((l = e.minSamples) != null ? l : 1) || e.onlyRisky && s.degraded === 0 && s.missed === 0);
  }), i = (s) => s.missed * 100 + s.degraded * 10 + (s.worstLevel > 1 ? 1 : 0);
  return o.sort((s, l) => i(l) - i(s) || l.lastAt - s.lastAt || s.stepId.localeCompare(l.stepId)), o.slice(0, (a = e.limit) != null ? a : 50);
}
function hs(t) {
  return t < 0 ? "未命中" : t === 0 ? "首选命中" : `第 ${t + 1} 顺位`;
}
const is = "TapLu", ss = "0.1.0-dev.3";
function gs() {
  return { name: is, version: ss };
}
function ws(t = {}) {
  var e;
  return Pr({ ...t, renderer: (e = t.renderer) != null ? e : Oi() });
}
export {
  is as NAME,
  us as createBrowserRouter,
  xr as createContinuationStore,
  ws as createFromRenderer,
  Pr as createGuide,
  cs as createHttpStore,
  ls as createLocalStore,
  Mr as createMemoryStore,
  as as createSessionStore,
  ds as createStaticRouter,
  dr as describeTarget,
  Oi as driverRenderer,
  hr as evaluateCondition,
  hs as hitLevelLabel,
  gs as info,
  ps as isPicking,
  Lr as isVisible,
  Ae as looksGeneratedId,
  gr as matchBranch,
  Cr as matchesExpect,
  Mr as memoryStore,
  vs as pickElement,
  Oi as renderer,
  ns as resolvePickTarget,
  Tt as resolveTarget,
  Xt as routeMatches,
  Ji as suggestStepId,
  ms as summarizeHits,
  fs as toStep,
  ss as version,
  Ir as waitForTarget
};
//# sourceMappingURL=taplu.mjs.map
