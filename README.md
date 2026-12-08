<picture>
  <source media="(max-width: 600px)" srcset="assets/readme/hero-zh-mobile.svg">
  <img src="assets/readme/hero-zh.svg" alt="数据星图：从想法或数据表出发，查看充电场站运营所需的数据集和字段" width="100%">
</picture>

# 数据星图 · 杭州

数据星图帮助应用设计者把业务问题拆成可查证的数据需求。以水库巡查为例，从案例进入「雨量观测」，可以查看关联数据集、样本字段及来源，也能标记仍需补充的数据。

[打开在线数据星图](https://9p307r8l8gqxk.villa.functorz-app.com/index.html#map) · [查看水库案例](https://9p307r8l8gqxk.villa.functorz-app.com/index.html#app/water/1)

## 从案例到自己的方案

1. 在「案例」里选一个应用，查看它要解决的问题和软件功能。
2. 展开星图中的分类，查看每个数据集的字段、来源和匹配状态。
3. 选择「基于此方案魔改」，调整分类、名称或说明。合并所选分类后，助手回复里会出现新版方案和完整 JSON，上一个版本保留为只读记录。
4. 草稿在当前浏览器暂存；登录后可保存到账户。路演时可从右上角打开「投屏」，单独校正横向或纵向比例。

## 本地预览

在仓库根目录运行：

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory discovery
```

打开 [本地水库案例](http://127.0.0.1:8000/index.html#app/water/1)。前端内置水库工程和自驾社群两个示例。完整目录会通过网络加载，登录、账户保存及在线 AI 助手依赖已配置的服务，可在正式站体验。静态预览无需 API key。

## 仓库内容

| 路径 | 用途 |
| --- | --- |
| `discovery/` | 可直接托管的静态前端，含星图、案例、助手、投屏页面及可公开的目录资源 |
| `discovery/tests/` | Chrome 浏览器回归，验证主题切换和投屏比例 |
| `assets/readme/` | 桌面和手机使用的中文 SVG 头图及 PNG 预览 |

在装有 Node.js、Playwright 和 Chrome 的环境中，从仓库根目录运行：

```sh
node discovery/tests/palette-switch.cjs
node discovery/tests/projection.cjs
```

## 数据打标

[目录主题打标 CSV](reference/data/目录主题打标.csv) 覆盖 24,399 条目录和 331 个探索主题。每行以资源 ID 标识一条目录，附上表名、主题 ID、主题名称、与主题中心的余弦相似度及复核标记。相似度低于 0.35 的记录标记为需复核。主题来自项目聚类，用于检索。
