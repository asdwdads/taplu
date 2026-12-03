import io

# ---------- docs/01：exclusive 段补充 crossTab 与 interrupted ----------
p = 'C:/Users/liule/Desktop/MavenProject/taplu/docs/01-契约-数据模型与API.md'
s = io.open(p, encoding='utf-8').read()

old = """- 新的引导开始播放时，先把页面上其它正在播放的实例以 `closed` 结束，再接管屏幕；
- 想自己管（例如同一页面不同区域的两条互不相干的引导）：`createGuide({ exclusive: false })`；
- 结束、跳过、关闭都会释放占用，不留残影。"""
new = """- 新的引导开始播放时，先把页面上其它正在播放的实例以 `interrupted` 结束，再接管屏幕；
- 想自己管（例如同一页面不同区域的两条互不相干的引导）：`createGuide({ exclusive: false })`；
- 结束、跳过、关闭都会释放占用，不留残影。

被抢占用 `interrupted` 而不是 `closed`，是因为这两件事的后果不一样：`closed` 表示用户自己关掉了，算「看过」，以后不再自动播；`interrupted` 表示被别人接手，用户没看完，进度只记 `started`，下次进页面还应该教。

### 7.0.1 跨标签页

同一份教程在两个标签页里各播一套，遮罩会各盖各的，进度也会互相覆盖——最后写的那个赢，用户看到的可能是「明明看完了又被重播」。

内核用 `BroadcastChannel` 协调：任何一个实例开始播放时广播 `{ type: 'claim', tab, flowKey }`，收到同 `flowKey` 的广播且自己正在播的实例让出（同样是 `interrupted`）。

```ts
createGuide({ crossTab: 'halt' })    // 缺省：让出
createGuide({ crossTab: 'ignore' })  // 各播各的，互不干扰
```

三条边界：

- 只在浏览器支持 `BroadcastChannel` 时生效，老环境自动退化成「各标签页互不知情」，不报错；
- 收到广播的前提是**同一条流程**（`flowKey` 相同），不同教程互不影响；
- 广播的是「我要播」，不是「我在播到第几步」，所以它只解决抢屏与进度互相覆盖，不做跨标签的进度同步——续播靠 `taplu:continue` 便签。"""
assert s.count(old) == 1
s = s.replace(old, new)

s = s.replace(
    "guide.on('end',    (result: { flowKey: string; reason: 'done'|'skipped'|'closed'|'error' }) => void)",
    "guide.on('end',    (result: { flowKey: string; reason: 'done'|'skipped'|'closed'|'route'|'error'|'interrupted' }) => void)",
)

old2 = "guide.skip(reason?: string): Promise<void>"
assert s.count(old2) == 1

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('docs/01 ok')

# ---------- docs/20：记录「被抢占不记看过」的修正 ----------
p = 'C:/Users/liule/Desktop/MavenProject/taplu/docs/20-健壮性测试报告.md'
s = io.open(p, encoding='utf-8').read()
anchor = "## 七、配置台里的保存前检查"
if anchor in s:
    addition = """## 六点五、一处会误判「看过」的修正

原来的实现里，引导被别处抢走时按 `closed` 结束——而 `closed` 算「用户自己关掉」，会写进「看过」记录，结果是：同一页面开了两条引导、或者用户开了两个标签页，第一个被收起的引导就被永久标记成「看过了」，以后不再自动播。

现在拆出 `interrupted`：被抢占只记 `started`，不算看过。三处触发点——同页另一处引导开始、另一个标签页开始播同一条、以及未来的其它接管场景。

"""
    s = s.replace(anchor, addition + anchor, 1)
    io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
    print('docs/20 ok')
else:
    print('docs/20 anchor missing')

# ---------- README：能力表补一行 ----------
p = 'C:/Users/liule/Desktop/MavenProject/taplu/README.md'
s = io.open(p, encoding='utf-8').read()
old = "| 同一页面只放一处引导 |"
if old in s:
    idx = s.index(old)
    line_end = s.index('\n', idx)
    row = "\n| **跨标签页协调**：同一条流程在另一个标签页开始播放时，本页让出并记 `interrupted`（不算看过） | 已实现 |"
    s = s[:line_end] + row + s[line_end:]
    io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
    print('README ok')
else:
    print('README anchor missing')
