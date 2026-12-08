<picture>
  <source media="(max-width: 600px)" srcset="assets/readme/hero-zh-mobile.svg">
  <img src="assets/readme/hero-zh.svg" alt="数据星图：从想法或数据表出发，查看充电场站运营所需的数据集和字段" width="100%">
</picture>

# 数据星图 · 杭州

1. **从 idea 到数据模型**：告诉 AI 你想做什么。比如输入「我想做水库巡查」，就能看到雨量观测需要哪些数据集、哪些字段，以及哪些数据还待补充。
2. **根据 idea 找到你的合伙人**：打开与你的想法相关的案例，点「找队友」。登录后可以联系对这个方向感兴趣的人，也可以留下自己的联系方式。

[输入你的 idea](https://9p307r8l8gqxk.villa.functorz-app.com/index.html#idea) · [浏览案例找队友](https://9p307r8l8gqxk.villa.functorz-app.com/index.html#apps)

## 本地预览

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory discovery
```

[打开本地水库案例](http://127.0.0.1:8000/index.html#app/water/1)。静态预览无需 API key，AI 对话和找队友可在正式站体验。

## 浏览器测试

安装 Node.js、Playwright 和 Chrome 后，在仓库根目录运行：

```sh
node discovery/tests/palette-switch.cjs
node discovery/tests/projection.cjs
```
