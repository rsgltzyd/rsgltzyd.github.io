# 雨霖铃

基于 [astro-theme-typography](https://github.com/moeyua/astro-theme-typography)（活版印字）的个人站点。

技术栈：Astro 7、npm、GitHub Pages。

## 本地

需要 Node.js 24、npm 11。版本以 `package.json` 的 `packageManager` 为准。

```sh
npm ci
npm run dev
```

构建与预览：

```sh
npm run build
npm run preview
```

## 内容

- 正文章：`src/content/posts/`（frontmatter 需要 `title`、`pubDate`）
- 随想：`src/content/notes/`（`pubDate` 必需，`title` 可选），页面路径 `/notes`，不进入首页与主 RSS
- 关于：`src/content/spec/about.md`
- 站点配置：只改 `src/.config/user.ts`，不要改 `default.ts`

## 检查

```sh
npm ci
npm run lint
npm run check
npm run build
```
