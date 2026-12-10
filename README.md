# 雨霖铃

基于 [astro-theme-typography](https://github.com/moeyua/astro-theme-typography)（活版印字）的个人站点。

技术栈：Astro 7、npm、GitHub Pages。

## 本地

需要 Node.js 24、npm 11。

```sh
npm ci
npm run dev
```

构建与预览

```sh
npm run build
npm run preview
```

## 内容

- 正文章：`src/content/posts/`
- 随想：`src/content/notes/`
- 关于：`src/content/spec/about.md`
- 站点配置：`src/.config/user.ts`

新建：

```sh
npm run theme:create
npm run theme:create-note
```

## 检查

```sh
npm run lint
npm run lint:fix
npm run check
npm run typecheck
npm run build
```