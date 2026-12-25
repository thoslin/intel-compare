# 模型 Intelligence Index 对比

在线页面：https://thoslin.github.io/intel-compare/

对比 [Artificial Analysis](https://artificialanalysis.ai/) Intelligence Index 中各模型在不同推理强度（Low / Medium / High / Xhigh / Max…）下的分数。可以切换横向/纵向、排序、分组、着色，按模型和推理强度筛选，并导出 PNG/SVG。

## 更新数据

到 **Actions → Scrape → Run workflow** 手动运行。工作流会：

1. 按 `models.config.json` 抓取每个模型的 `https://artificialanalysis.ai/models/<slug>` 页面
2. 写入 `data/models.json`，并在 `data/history/YYYY-MM-DD.json` 保存当天快照
3. 数据有变化时提交到 main，GitHub Pages 随之自动重新部署

单个模型抓取失败时会沿用上次的数据，并在页面的「数据管理」中标记为失败。

## 增删模型

编辑 `models.config.json`。`slug` 是模型页网址的最后一段，例如 `https://artificialanalysis.ai/models/claude-opus-5-6` 对应 `claude-opus-5-6`；`vendor` 可选，用于覆盖自动识别的厂商；`name` 可选，用于覆盖显示名；`region` 可选，设为 `"cn"` 的模型会出现在页面的「国产模型」分组和预设中（默认 `"intl"`，即国际模型）。改完后运行一次抓取。

## 本地运行

```sh
node scripts/scrape.mjs        # Node 20+，无需安装依赖
npx serve .                     # 或任意静态服务器，然后打开页面
```
