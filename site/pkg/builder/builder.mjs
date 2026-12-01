import { hitLevelLabel as Dt, createMemoryStore as Gt, createGuide as Vt, driverRenderer as qt, pickElement as zt, toStep as Wt, summarizeHits as Yt } from "@liuqinhang/taplu";
const Rt = "draft-flow", st = "未命名流程", Xt = 1;
function Qt(t = {}) {
  var n, o, e;
  return {
    key: (n = t.key) != null ? n : Rt,
    name: (o = t.name) != null ? o : st,
    version: (e = t.version) != null ? e : 1,
    steps: [],
    next: t.next
  };
}
function Zt(t, n) {
  var p, f, x, g, L, m;
  const o = t.next, e = {
    flowKey: ((f = (p = n.flowKey) != null ? p : o == null ? void 0 : o.flowKey) != null ? f : "").trim(),
    route: te((g = (x = n.route) != null ? x : o == null ? void 0 : o.route) != null ? g : "")
  };
  if (((m = (L = n.carryState) != null ? L : o == null ? void 0 : o.carryState) != null ? m : !1) && (e.carryState = !0), !e.flowKey) {
    delete t.next;
    return;
  }
  t.next = e;
}
function te(t) {
  return t.trim() || void 0;
}
function Ft(t) {
  return JSON.parse(JSON.stringify(t));
}
function Ht(t, n) {
  var a, p, f;
  const o = Ft(t);
  o.id = o.id || `step-${n + 1}`;
  const e = (p = (a = o.content) == null ? void 0 : a.title) == null ? void 0 : p.trim();
  return o.content = {
    ...(f = o.content) != null ? f : {},
    title: e || `第 ${n + 1} 步`
  }, o;
}
function ee(t, n) {
  const o = new Set(t.steps.map((a) => a.id));
  if (!o.has(n)) return n;
  let e = 2;
  for (; o.has(`${n}-${e}`); ) e += 1;
  return `${n}-${e}`;
}
function Ct(t, n, o) {
  const e = ee(t, n.id || `step-${t.steps.length + 1}`), a = { ...Ft(n), id: e }, p = Math.max(0, Math.min(t.steps.length, t.steps.length));
  return t.steps.splice(p, 0, a), p;
}
function Kt(t, n, o) {
  const e = t.steps[n];
  if (!e) return;
  const a = { ...e, ...o };
  o.content && (a.content = { ...e.content, ...o.content }), o.highlight && (a.highlight = { ...e.highlight, ...o.highlight }), o.allow && (a.allow = { ...e.allow, ...o.allow }), o.advance && (a.advance = { ...e.advance, ...o.advance }), t.steps[n] = a;
}
function ne(t, n) {
  return n < 0 || n >= t.steps.length ? Math.max(0, t.steps.length - 1) : (t.steps.splice(n, 1), Math.min(n, t.steps.length - 1));
}
function oe(t, n, o) {
  if (n < 0 || n >= t.steps.length) return n;
  const e = Math.max(0, Math.min(o, t.steps.length - 1));
  if (e === n) return n;
  const [a] = t.steps.splice(n, 1);
  return a ? (t.steps.splice(e, 0, a), e) : n;
}
function re(t) {
  return t.trim().replace(/\s+/g, "-") || Rt;
}
function J(t) {
  const n = {
    schemaVersion: Xt,
    key: re(t.key),
    version: t.version,
    name: t.name.trim() || st,
    steps: t.steps.map(Ht)
  }, o = t.next;
  if (o && o.flowKey) {
    const e = o.carryState ? { flowKey: o.flowKey, carryState: !0 } : { flowKey: o.flowKey };
    o.route && (e.route = o.route), n.next = [e];
  }
  return n;
}
function rt(t) {
  var n, o, e, a;
  return {
    key: t.key,
    name: (n = t.name) != null ? n : st,
    version: (o = t.version) != null ? o : 1,
    steps: ((e = t.steps) != null ? e : []).map((p, f) => Ht(p, f)),
    next: (a = t.next) != null && a[0] ? { ...t.next[0] } : void 0
  };
}
function Nt(t, n) {
  var o, e;
  return ((e = (o = t.content) == null ? void 0 : o.title) == null ? void 0 : e.trim()) || `第 ${n + 1} 步`;
}
function At(t) {
  var e, a;
  const n = (a = (e = t.target) == null ? void 0 : e.candidates) == null ? void 0 : a[0];
  if (!n) return "无锚点（居中步骤）";
  const o = n.expr.length > 34 ? `${n.expr.slice(0, 34)}…` : n.expr;
  return `${n.kind}:${o}`;
}
const se = [
  ["", "自动"],
  ["top", "上方"],
  ["right", "右侧"],
  ["bottom", "下方"],
  ["left", "左侧"]
], ie = [
  ["ignore", "忽略（不响应）"],
  ["skip", "单击跳过"],
  ["block", "拦截（仅可点击锚点）"]
], ae = [
  ["skip", "跳过该步骤"],
  ["center", "居中显示"],
  ["abort", "中止引导流程"]
], ce = [
  ["click", "点击"],
  ["input", "输入"],
  ["change", "变更"],
  ["navigate", "路由跳转"]
], de = [
  ["skip", "跳过"],
  ["hint", "提示后再等待一轮"],
  ["abort", "中止"]
];
function r(t, n, o) {
  const e = document.createElement(t);
  return n && (e.className = n), o !== void 0 && (e.textContent = o), e;
}
function K(t, n, o) {
  const e = r("label", "tb-row");
  return e.append(r("span", "tb-row-label", t), n), o && e.append(r("span", "tb-row-hint", o)), e;
}
function Q(t, n, o) {
  const e = r("select", "tb-input");
  for (const [a, p] of t) {
    const f = r("option", void 0, p);
    f.value = a, e.append(f);
  }
  return e.value = n, e.addEventListener("change", () => o(e.value)), e;
}
function le(t) {
  const n = r("aside", "taplu-builder");
  n.setAttribute("data-taplu-builder", "");
  const o = r("header", "tb-head"), e = r("div", "tb-title");
  e.append(r("strong", void 0, "踏路 · 配置台"), r("span", "tb-ver", "0.1"));
  const a = r("button", "tb-icon", "收起");
  a.type = "button", a.addEventListener("click", () => n.classList.add("is-collapsed")), o.append(e, a);
  const p = r("button", "tb-reopen", "踏路");
  p.type = "button", p.addEventListener("click", () => n.classList.remove("is-collapsed"));
  const f = r("div", "tb-meta"), x = r("input", "tb-input");
  x.placeholder = "流程名称", x.addEventListener("input", () => t.setMeta({ name: x.value }));
  const g = r("input", "tb-input");
  g.placeholder = "flow key", g.addEventListener("input", () => t.setMeta({ key: g.value }));
  const L = r("input", "tb-input");
  L.placeholder = "下一页的流程 key", L.addEventListener("input", () => t.setMeta({ nextFlowKey: L.value }));
  const m = r("input", "tb-input");
  m.placeholder = "例如 /next/settings.html", m.addEventListener("input", () => t.setMeta({ nextRoute: m.value }));
  const I = r("input");
  I.type = "checkbox", I.addEventListener("change", () => t.setMeta({ nextCarry: I.checked }));
  const U = r("div", "tb-next"), k = r("label", "tb-check");
  k.append(I, r("span", void 0, "带上本页状态（carryState）")), U.append(
    r("span", "tb-next-title", "流程结束后继续下一页"),
    K("下一页流程 key", L, "留空表示到此结束"),
    K("下一页路径", m, "留空表示在本页继续"),
    k
  ), f.append(
    K("流程名称", x),
    K("flow key", g, "同一页面存在多条流程时据此区分"),
    U
  );
  const T = r("div", "tb-actions"), w = (s, c, l = !1) => {
    const b = r("button", l ? "tb-btn primary" : "tb-btn", s);
    return b.type = "button", b.dataset.op = c, b;
  };
  T.append(
    w("拾取锚点", "pick", !0),
    w("居中步骤", "add-centered"),
    w("预览", "preview"),
    w("停止", "stop"),
    w("清空", "clear"),
    w("锚点健康度", "toggle-hits")
  );
  const u = r("p", "tb-notice");
  u.hidden = !0;
  const R = r("ol", "tb-list"), H = r("div", "tb-form"), j = r("details", "tb-json");
  j.append(r("summary", void 0, "导出的 JSON"));
  const et = r("pre", "tb-json-body"), i = r("div", "tb-json-actions"), d = r("button", "tb-btn", "复制");
  d.type = "button", d.dataset.op = "copy";
  const S = r("button", "tb-btn", "粘贴导入");
  S.type = "button", S.dataset.op = "import", i.append(d, S), j.append(et, i);
  const y = r("details", "tb-hits");
  y.append(r("summary", void 0, "锚点健康度"));
  const B = r(
    "p",
    "tb-hits-hint",
    "预览时记录每一步的命中顺位。首选候选未命中、改由后续候选命中的步骤排在前列。页面表现无差异，此处可见。"
  ), h = r("div", "tb-hits-body"), P = r("div", "tb-json-actions"), z = r("button", "tb-btn", "清空统计");
  z.type = "button", z.dataset.op = "clear-hits", P.append(z), y.append(B, h, P), n.append(p, o, f, T, u, R, H, y, j);
  let W = -1;
  const Y = () => {
    if (R.textContent = "", t.draft.steps.length === 0) {
      const c = r("li", "tb-empty", "暂无步骤。使用「拾取锚点」从页面选取，或使用「居中步骤」添加纯文字步骤。");
      R.append(c);
    }
    t.draft.steps.forEach((c, l) => {
      const b = r("li", l === t.selected ? "tb-item on" : "tb-item");
      b.dataset.index = String(l);
      const E = r("button", "tb-item-main");
      E.type = "button", E.dataset.op = "select", E.dataset.index = String(l), E.append(
        r("span", "tb-item-no", String(l + 1)),
        r("span", "tb-item-title", Nt(c, l)),
        r("span", "tb-item-target", At(c))
      );
      const N = r("div", "tb-item-ops"), C = (D, G, tt = !1) => {
        const V = r("button", "tb-icon", D);
        return V.type = "button", V.dataset.op = G, V.dataset.index = String(l), V.disabled = tt, V;
      };
      N.append(C("↑", "up", l === 0), C("↓", "down", l === t.draft.steps.length - 1), C("✕", "remove")), b.append(E, N), R.append(b);
    });
    const s = t.draft.next;
    if (s != null && s.flowKey) {
      const c = s.route ? `前往 ${s.route}` : "在本页";
      R.append(r("li", "tb-next-hint", `结束后${c}继续「${s.flowKey}」`));
    }
  }, it = () => {
    var dt, lt, ut, pt, ft, mt, vt, yt, ht, bt, gt, wt, kt, xt, St, Et, Lt, Mt, $t, Tt, Ot;
    H.textContent = "";
    const s = t.draft.steps[t.selected];
    if (!s) {
      H.append(r("div", "tb-empty", "选中左侧步骤后可编辑文案与推进方式。")), W = -1;
      return;
    }
    W = t.selected;
    const c = t.selected, l = r("input", "tb-input");
    l.value = (lt = (dt = s.content) == null ? void 0 : dt.title) != null ? lt : "", l.placeholder = "用一句话说明该步骤的操作", l.addEventListener("input", () => {
      t.update(c, { content: { title: l.value } }), O();
    });
    const b = r("textarea", "tb-input tb-textarea");
    b.rows = 3, b.value = (pt = (ut = s.content) == null ? void 0 : ut.body) != null ? pt : "", b.placeholder = "补充说明，可留空", b.addEventListener("input", () => {
      t.update(c, { content: { body: b.value } }), O();
    });
    const E = Q(se, (ft = s.placement) != null ? ft : "", (v) => {
      t.update(c, { placement: v || void 0 }), O();
    }), N = r("div", "tb-target");
    N.append(
      r("span", "tb-target-text", At(s)),
      r("span", "tb-target-meta", s.target ? `候选选择器 ${s.target.candidates.length} 条` : "无候选选择器")
    );
    const C = r("button", "tb-btn", "重新拾取");
    C.type = "button", C.addEventListener("click", () => t.pick(c)), N.append(C);
    const D = r("div", "tb-action-box"), G = r("input");
    G.type = "checkbox", G.checked = ((mt = s.advance) == null ? void 0 : mt.mode) === "action";
    const tt = r("label", "tb-check");
    tt.append(G, r("span", void 0, "仅在用户操作后进入下一步"));
    const V = Q(
      ce,
      (ht = (yt = (vt = s.advance) == null ? void 0 : vt.action) == null ? void 0 : yt.event) != null ? ht : "click",
      (v) => {
        var M, F, A, $, _, X;
        t.update(c, {
          advance: {
            mode: "action",
            action: {
              event: v,
              timeoutMs: (A = (F = (M = s.advance) == null ? void 0 : M.action) == null ? void 0 : F.timeoutMs) != null ? A : 2e4,
              onTimeout: (X = (_ = ($ = s.advance) == null ? void 0 : $.action) == null ? void 0 : _.onTimeout) != null ? X : "skip"
            }
          }
        }), O();
      }
    ), q = r("input", "tb-input");
    q.type = "number", q.min = "1000", q.step = "1000", q.value = String((wt = (gt = (bt = s.advance) == null ? void 0 : bt.action) == null ? void 0 : gt.timeoutMs) != null ? wt : 2e4), q.addEventListener("change", () => {
      var v, M, F, A, $, _;
      t.update(c, {
        advance: {
          mode: "action",
          action: {
            event: (F = (M = (v = s.advance) == null ? void 0 : v.action) == null ? void 0 : M.event) != null ? F : "click",
            timeoutMs: Math.max(1e3, Number(q.value) || 2e4),
            onTimeout: (_ = ($ = (A = s.advance) == null ? void 0 : A.action) == null ? void 0 : $.onTimeout) != null ? _ : "skip"
          }
        }
      }), O();
    });
    const Bt = Q(de, (St = (xt = (kt = s.advance) == null ? void 0 : kt.action) == null ? void 0 : xt.onTimeout) != null ? St : "skip", (v) => {
      var M, F, A, $, _, X;
      t.update(c, {
        advance: {
          mode: "action",
          action: {
            event: (A = (F = (M = s.advance) == null ? void 0 : M.action) == null ? void 0 : F.event) != null ? A : "click",
            timeoutMs: (X = (_ = ($ = s.advance) == null ? void 0 : $.action) == null ? void 0 : _.timeoutMs) != null ? X : 2e4,
            onTimeout: v
          }
        }
      }), O();
    });
    G.addEventListener("change", () => {
      var v;
      if (G.checked) {
        const M = (v = s.advance) == null ? void 0 : v.action;
        t.update(c, {
          advance: {
            mode: "action",
            action: M != null ? M : { event: "click", timeoutMs: 2e4, onTimeout: "skip" }
          }
        });
      } else
        t.update(c, { advance: { mode: "click" } });
      it(), O();
    }), D.append(
      tt,
      K("监听事件", V, "「路由跳转」适用于点击后切换页面的按钮"),
      K("超时（毫秒）", q),
      K("超时后", Bt)
    );
    const ct = r("div", "tb-allow"), ot = (v, M, F) => {
      const A = r("label", "tb-check"), $ = r("input");
      return $.type = "checkbox", $.checked = M, $.addEventListener("change", () => F($.checked)), A.append($, r("span", void 0, v)), A;
    };
    ct.append(
      ot("允许跳过", ((Et = s.allow) == null ? void 0 : Et.skip) !== !1, (v) => {
        t.update(c, { allow: { skip: v } }), O();
      }),
      ot("显示上一步", ((Lt = s.allow) == null ? void 0 : Lt.previous) !== !1, (v) => {
        t.update(c, { allow: { previous: v } }), O();
      }),
      ot("允许关闭", ((Mt = s.allow) == null ? void 0 : Mt.close) !== !1, (v) => {
        t.update(c, { allow: { close: v } }), O();
      })
    );
    const _t = Q(ie, (Tt = ($t = s.allow) == null ? void 0 : $t.clickOutside) != null ? Tt : "ignore", (v) => {
      t.update(c, {
        allow: { clickOutside: v }
      }), O();
    }), Ut = Q(ae, (Ot = s.onMiss) != null ? Ot : "skip", (v) => {
      t.update(c, { onMiss: v }), O();
    });
    H.append(
      r("div", "tb-form-title", `第 ${c + 1} 步`),
      K("标题", l),
      K("正文", b),
      K("气泡位置", E),
      N,
      D,
      r("div", "tb-form-title", "允许的操作"),
      ct,
      K("点击其它区域", _t, "「拦截」表示仅可点击高亮区域推进"),
      K("锚点未命中时", Ut)
    );
  }, nt = () => {
    et.textContent = t.exportJson();
  }, at = () => {
    var c, l;
    document.activeElement !== x && (x.value = t.draft.name), document.activeElement !== g && (g.value = t.draft.key);
    const s = t.draft.next;
    document.activeElement !== L && (L.value = (c = s == null ? void 0 : s.flowKey) != null ? c : ""), document.activeElement !== m && (m.value = (l = s == null ? void 0 : s.route) != null ? l : ""), I.checked = (s == null ? void 0 : s.carryState) === !0;
  }, O = () => {
    Y(), nt();
  }, Pt = (s) => {
    const c = t.draft.steps.findIndex((l) => l.id === s);
    return c < 0 ? s : Nt(t.draft.steps[c], c);
  }, Z = () => {
    h.textContent = "";
    const s = t.hits();
    if (s.length === 0) {
      h.append(r("p", "tb-empty", "暂无采样数据，先执行一次预览。"));
      return;
    }
    for (const c of s) {
      const l = c.missed > 0 || c.degraded > 0, b = r("div", l ? "tb-hit risky" : "tb-hit"), E = r("div", "tb-hit-head");
      E.append(
        r("strong", void 0, Pt(c.stepId)),
        r("span", "tb-hit-level", Dt(c.worstLevel))
      );
      const N = `${c.samples} 次 · 首选命中 ${c.fresh} · 降级 ${c.degraded} · 未命中 ${c.missed}`;
      b.append(E, r("span", "tb-hit-detail", N)), h.append(b);
    }
  }, It = () => {
    at(), Y(), (W !== t.selected || H.childElementCount === 0) && it(), Z(), nt();
  }, jt = (s, c) => {
    u.textContent = s, u.hidden = !s, u.classList.toggle("is-error", c === "error"), s && window.setTimeout(() => {
      u.textContent === s && (u.hidden = !0);
    }, 3200);
  };
  return n.addEventListener("click", (s) => {
    var N;
    const c = s.target, l = c == null ? void 0 : c.closest("[data-op]");
    if (!l) return;
    const b = l.dataset.op, E = l.dataset.index ? Number(l.dataset.index) : -1;
    switch (b) {
      case "pick":
        t.pick();
        return;
      case "add-centered":
        t.addCentered();
        return;
      case "preview":
        t.preview();
        return;
      case "stop":
        t.stop();
        return;
      case "clear":
        t.clear();
        return;
      case "toggle-hits":
        y.open = !y.open, y.open && Z();
        return;
      case "clear-hits":
        t.clearHits(), Z();
        return;
      case "select":
        t.select(E);
        return;
      case "up":
        t.move(E, -1);
        return;
      case "down":
        t.move(E, 1);
        return;
      case "remove":
        t.remove(E);
        return;
      case "copy": {
        const C = t.exportJson();
        (N = navigator.clipboard) == null || N.writeText(C).then(
          () => t.notify("JSON 已复制到剪贴板"),
          () => t.notify("复制失败，请手动选中 JSON 复制", "error")
        );
        return;
      }
      case "import": {
        const C = window.prompt("粘贴导出的 JSON（将覆盖当前草稿）");
        if (C === null) return;
        const D = t.importJson(C);
        D ? t.notify(D, "error") : t.notify("已导入");
        return;
      }
      default:
        return;
    }
  }), at(), Z(), nt(), {
    root: n,
    refresh: It,
    setPreviewing(s) {
      n.classList.toggle("is-previewing", s);
    },
    notice: jt,
    destroy() {
      n.remove();
    }
  };
}
const ue = "taplu:builder:draft", Jt = 400;
function pe(t) {
  if (typeof t == "string") {
    const n = document.querySelector(t);
    if (!n) throw new Error(`TapLu builder: 未找到挂载点 ${t}`);
    return n;
  }
  return t || document.body;
}
function fe(t) {
  if (!t) return [];
  try {
    const n = window.localStorage.getItem(t);
    if (!n) return [];
    const o = JSON.parse(n);
    return Array.isArray(o) ? o : [];
  } catch {
    return [];
  }
}
function me(t) {
  if (!t) return null;
  try {
    const n = window.localStorage.getItem(t);
    if (!n) return null;
    const o = JSON.parse(n);
    return !o || typeof o != "object" || !o.draft ? null : o;
  } catch {
    return null;
  }
}
async function ve(t, n, o) {
  const e = t.contentWindow, a = t.contentDocument;
  if (!e || !a) throw new Error("无法获取 iframe 文档：跨域或尚未加载完成");
  if (e.TapLu && typeof e.TapLu.createGuide == "function") return e.TapLu;
  const p = n != null ? n : he();
  if (!p) throw new Error("未找到 taplu.iife.js 地址，请为 createBuilder 传入 playerUrl");
  const f = o != null ? o : ye(p);
  if (f) {
    const g = a.createElement("link");
    g.rel = "stylesheet", g.href = new URL(f, document.baseURI).href, a.head.append(g);
  }
  const x = new URL(p, document.baseURI).href;
  if (await new Promise((g, L) => {
    const m = a.createElement("script");
    m.src = x, m.onload = () => g(), m.onerror = () => L(new Error(`脚本注入失败：${x}`)), a.head.append(m);
  }), !e.TapLu || typeof e.TapLu.createGuide != "function")
    throw new Error("脚本注入后 iframe 内仍无 TapLu，可能被 CSP 阻止");
  return e.TapLu;
}
function ye(t) {
  return /taplu(\.min)?\.iife\.js(\?.*)?$/.test(t) ? t.replace(/taplu(\.min)?\.iife\.js(\?.*)?$/, "taplu.css") : null;
}
function he() {
  var n;
  const t = document.querySelectorAll("script[src]");
  for (const o of t) {
    const e = (n = o.getAttribute("src")) != null ? n : "";
    if (/taplu(\.min)?\.iife\.js$/.test(e)) return e;
  }
  return null;
}
function ge(t = {}) {
  const n = t.storageKey === void 0 ? ue : t.storageKey, o = me(n);
  let e;
  t.flow ? e = rt(t.flow) : o ? e = o.draft : e = Qt({ name: t.name, key: t.key });
  let a = o && o.draft === e ? o.selected : 0;
  a = Math.max(0, Math.min(a, e.steps.length - 1));
  const p = n ? `${n}:hits` : null;
  let f = fe(p);
  const x = (i) => {
    if (f.push(i), f.length > Jt && f.splice(0, f.length - Jt), !!p)
      try {
        window.localStorage.setItem(p, JSON.stringify(f));
      } catch {
      }
  }, g = () => Yt(f), L = () => {
    if (f = [], !!p)
      try {
        window.localStorage.removeItem(p);
      } catch {
      }
  };
  let m = null, I = !1;
  const U = /* @__PURE__ */ new Map(), k = (i, d) => {
    const S = U.get(i);
    if (S)
      for (const y of S)
        try {
          y(d);
        } catch (B) {
          console.warn("[TapLu builder] 监听器抛出异常", B);
        }
  }, T = () => {
    if (n)
      try {
        window.localStorage.setItem(n, JSON.stringify({ draft: e, selected: a }));
      } catch {
      }
  }, w = {
    get draft() {
      return e;
    },
    get selected() {
      return a;
    },
    pick(i) {
      j.pick(i);
    },
    preview() {
      j.preview();
    },
    stop() {
      j.stop();
    },
    clear() {
      e.steps.length && !window.confirm("清空当前草稿的全部步骤？") || (e.steps = [], a = 0, w.notify("已清空"), R());
    },
    select(i) {
      a = Math.max(0, Math.min(i, e.steps.length - 1)), T(), u.refresh();
    },
    update(i, d) {
      Kt(e, i, d), T(), k("change", J(e));
    },
    move(i, d) {
      a = oe(e, i, i + d), T(), u.refresh(), k("change", J(e));
    },
    remove(i) {
      a = ne(e, i), T(), u.refresh(), k("change", J(e)), w.notify("已删除该步骤");
    },
    setMeta(i) {
      if (i.key !== void 0 && (e.key = i.key), i.name !== void 0 && (e.name = i.name), i.nextFlowKey !== void 0 || i.nextRoute !== void 0 || i.nextCarry !== void 0) {
        Zt(e, {
          ...i.nextFlowKey === void 0 ? {} : { flowKey: i.nextFlowKey },
          ...i.nextRoute === void 0 ? {} : { route: i.nextRoute },
          ...i.nextCarry === void 0 ? {} : { carryState: i.nextCarry }
        }), T(), u.refresh(), k("change", J(e));
        return;
      }
      T(), k("change", J(e));
    },
    addCentered() {
      a = Ct(e, {
        id: "",
        content: { title: "", body: "" }
      }), T(), u.refresh(), k("change", J(e)), w.notify("已添加居中步骤，填写文案后即可预览");
    },
    exportJson() {
      const i = J(e);
      return JSON.stringify(i, null, 2);
    },
    importJson(i) {
      try {
        const d = JSON.parse(i);
        return !d || typeof d != "object" || !Array.isArray(d.steps) ? "JSON 中缺少 steps 数组，不是有效的 GuideFlow" : (e = rt(d), a = 0, T(), u.refresh(), k("change", J(e)), null);
      } catch (d) {
        return `解析失败：${d.message}`;
      }
    },
    hits() {
      return g();
    },
    clearHits() {
      L();
    },
    notify(i, d) {
      u.notice(i, d);
    }
  }, u = le(w), R = () => {
    u.refresh(), k("change", J(e));
  }, H = () => {
    m == null || m.stop(), m = null, u.setPreviewing(!1);
  }, j = {
    open() {
      u.root.classList.remove("is-collapsed"), u.root.hidden = !1;
    },
    close() {
      u.root.hidden = !0;
    },
    toggle() {
      u.root.hidden = !u.root.hidden;
    },
    destroy() {
      I || (I = !0, H(), U.clear(), u.destroy());
    },
    getFlow() {
      return J(e);
    },
    setFlow(i) {
      e = rt(i), a = 0, T(), R();
    },
    async pick(i) {
      var z, W;
      const d = (W = (z = t.frame) == null ? void 0 : z.contentDocument) != null ? W : document, S = i === void 0 ? "点击要高亮的锚点元素；按住 Alt 精确选择；Esc 取消" : `点击新的锚点位置，替换第 ${i + 1} 步；Esc 取消`;
      let y;
      try {
        y = await zt({ doc: d, hint: S });
      } catch (Y) {
        return w.notify(`拾取失败：${Y.message}`, "error"), k("error", Y), !1;
      }
      if (!y)
        return w.notify("已取消拾取"), !1;
      if (i !== void 0)
        return Kt(e, i, { target: y.target }), a = i, w.notify(`第 ${i + 1} 步的锚点已更新`), R(), k("pick", { index: i, target: y.target }), !0;
      const B = e.steps.length === 0 ? { placement: "right" } : {}, h = Wt(y.element, B), P = Ct(e, h);
      return a = P, w.notify(`已添加第 ${P + 1} 步，填写文案后即可预览`), R(), k("pick", { index: P, target: y.target }), !0;
    },
    async preview() {
      var B;
      if (e.steps.length === 0) {
        w.notify("暂无步骤，请先拾取锚点", "error");
        return;
      }
      H();
      const i = J(e), d = Gt({ flows: [i] }), S = {
        loadFlow: (h) => d.loadFlow(h),
        getProgress: (h) => d.getProgress(h),
        saveProgress: (h) => d.saveProgress(h),
        reportMiss: (h) => {
          d.reportMiss(h), x(h);
        },
        reportHit: (h) => {
          d.reportHit(h), x(h);
        }
      }, y = t.frame;
      if (y) {
        let h;
        try {
          h = await ve(y, t.playerUrl, t.playerCssUrl);
        } catch (P) {
          w.notify(`iframe 预览启动失败：${P.message}`, "error"), k("error", P);
          return;
        }
        m = h.createGuide({
          store: S,
          renderer: h.driverRenderer(),
          debug: !0,
          root: (B = y.contentDocument) != null ? B : void 0
        });
      } else
        m = Vt({ store: S, renderer: qt(), debug: !0 });
      m.on("end", () => {
        u.setPreviewing(!1), k("preview", { flow: i, reason: "end" });
      }), u.setPreviewing(!0), k("preview", i), m.start(i.key);
    },
    stop() {
      H(), w.notify("已停止预览");
    },
    hits() {
      return g();
    },
    clearHits() {
      L();
    },
    on(i, d) {
      var y;
      const S = (y = U.get(i)) != null ? y : /* @__PURE__ */ new Set();
      return S.add(d), U.set(i, S), () => S.delete(d);
    }
  };
  return pe(t.mount).append(u.root), u.refresh(), j;
}
export {
  ge as createBuilder,
  Qt as createDraft,
  rt as fromFlow,
  J as toFlow
};
//# sourceMappingURL=builder.mjs.map
