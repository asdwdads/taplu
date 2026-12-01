import { shallowRef as l, getCurrentInstance as f, onMounted as i, onBeforeUnmount as p, computed as r } from "vue";
import { createGuide as v } from "@liuqinhang/taplu";
const u = /* @__PURE__ */ new Map();
function m(o = {}) {
  var n;
  if (typeof window == "undefined") return null;
  const e = (n = o.id) != null ? n : "default", s = u.get(e);
  if (s) return s;
  const a = { ...o };
  delete a.id, delete a.autoResume;
  const t = v(a);
  return u.set(e, t), t;
}
function k(o = "default") {
  const e = u.get(o);
  e && (e.destroy(), u.delete(o));
}
function w(o = {}) {
  const e = m(o), s = l(e ? e.state() : null), a = l(e ? e.state().step : null);
  if (e && f()) {
    let t = [];
    i(() => {
      t = [
        e.on("change", (n) => {
          s.value = n;
        }),
        e.on("step", (n, c) => {
          s.value = n, a.value = c.step;
        }),
        e.on("end", () => {
          s.value = e.state();
        })
      ], o.autoResume !== !1 && e.resume();
    }), p(() => {
      for (const n of t) n();
      t = [];
    });
  }
  return {
    guide: e,
    state: s,
    step: a,
    active: r(() => {
      var t;
      return ((t = s.value) == null ? void 0 : t.active) === !0;
    }),
    index: r(() => {
      var t, n;
      return (n = (t = s.value) == null ? void 0 : t.stepIndex) != null ? n : -1;
    }),
    total: r(() => {
      var t, n;
      return (n = (t = s.value) == null ? void 0 : t.total) != null ? n : 0;
    }),
    canPrev: r(() => {
      var t;
      return ((t = s.value) == null ? void 0 : t.canPrev) === !0;
    }),
    canNext: r(() => {
      var t;
      return ((t = s.value) == null ? void 0 : t.canNext) === !0;
    }),
    start: (t) => {
      e == null || e.start(t);
    },
    resume: () => {
      var t;
      return (t = e == null ? void 0 : e.resume()) != null ? t : Promise.resolve(!1);
    },
    next: () => e == null ? void 0 : e.next(),
    prev: () => e == null ? void 0 : e.prev(),
    skipStep: () => e == null ? void 0 : e.skipStep(),
    skip: () => e == null ? void 0 : e.skip(),
    stop: () => e == null ? void 0 : e.stop()
  };
}
export {
  k as disposeGuide,
  m as getGuide,
  w as useGuide
};
//# sourceMappingURL=vue.mjs.map
