"""并发保存验收：两个编辑者先后保存同一条引导，后到的应当收到冲突而不是悄悄覆盖。

先起参考后端（同源静态 + API）：
    node apps/store-server/server.mjs
    python scripts/e2e-concurrent-save.py
"""
import io
import json
import sys
import urllib.request

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

BASE = "http://127.0.0.1:4180/api/guides"
KEY = "concurrent-demo"
out = []


def note(name, ok, detail=""):
    out.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name + ("  " + detail if detail else ""))


def call(method, path, body=None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("content-type", "application/json")
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8") or "null")
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode("utf-8") or "null")


def flow(title):
    return {
        "schemaVersion": 1,
        "key": KEY,
        "version": 1,
        "name": "并发演示",
        "steps": [{"id": "s1", "content": {"title": title}}],
    }


# 清场：删掉上一轮留下的记录
call("DELETE", f"/admin/flows/{KEY}")

status, first = call(
    "PUT",
    f"/admin/flows/{KEY}",
    {"key": KEY, "flow": flow("第一版"), "status": "draft", "createdAt": 0, "updatedAt": 0},
)
note("初始保存成功", status == 200 and first["updatedAt"] > 0, f"HTTP {status}, updatedAt={first.get('updatedAt')}")
base_version = first["updatedAt"]

# A 编辑者读到第 base_version 版，保存成功
status, saved = call(
    "PUT",
    f"/admin/flows/{KEY}",
    {
        "key": KEY,
        "flow": flow("A 改的版本"),
        "status": "draft",
        "createdAt": first["createdAt"],
        "updatedAt": base_version,
        "expectedUpdatedAt": base_version,
    },
)
note("A 基于最新版保存成功", status == 200, f"HTTP {status}")
note("版本号前进", saved["updatedAt"] != base_version, f"{base_version} → {saved.get('updatedAt')}")
a_version = saved["updatedAt"]

# B 编辑者手里还是 base_version，保存时应当被拒
status, conflict = call(
    "PUT",
    f"/admin/flows/{KEY}",
    {
        "key": KEY,
        "flow": flow("B 改的版本"),
        "status": "draft",
        "createdAt": first["createdAt"],
        "updatedAt": base_version,
        "expectedUpdatedAt": base_version,
    },
)
note("B 用过期版本保存被拒", status == 409, f"HTTP {status}")
note("冲突响应带回当前版本", bool(conflict and conflict.get("current")), str(conflict.get("current", {}).get("updatedAt")))
note(
    "服务端没有被 B 覆盖",
    bool(conflict and conflict["current"]["flow"]["steps"][0]["content"]["title"] == "A 改的版本"),
    str(conflict.get("current", {}).get("flow", {}).get("steps", [{}])[0]),
)

# B 重新载入后基于 a_version 覆盖保存
status, overwritten = call(
    "PUT",
    f"/admin/flows/{KEY}",
    {
        "key": KEY,
        "flow": flow("B 重新载入后写入"),
        "status": "draft",
        "createdAt": first["createdAt"],
        "updatedAt": a_version,
        "expectedUpdatedAt": a_version,
    },
)
note("B 重新载入后可以保存", status == 200, f"HTTP {status}")
note(
    "写入的是 B 的新内容",
    overwritten["flow"]["steps"][0]["content"]["title"] == "B 重新载入后写入",
    overwritten["flow"]["steps"][0]["content"]["title"],
)

# 不带 expectedUpdatedAt 的老客户端仍可保存（后写覆盖先写）
status, legacy = call(
    "PUT",
    f"/admin/flows/{KEY}",
    {"key": KEY, "flow": flow("老客户端"), "status": "draft", "createdAt": 0, "updatedAt": 0},
)
note("不带版本校验的老客户端仍能保存", status == 200, f"HTTP {status}")

call("DELETE", f"/admin/flows/{KEY}")

failed = [name for name, ok in out if not ok]
print("\n结果：", "全部通过" if not failed else "失败项 " + ", ".join(failed))
sys.exit(0 if not failed else 1)
