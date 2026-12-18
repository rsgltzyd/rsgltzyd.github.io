import antfu from '@antfu/eslint-config'

export default antfu(
  {
    // 只格式化代码相关文件；Markdown 文档不走 format/prettier
    formatters: {
      css: true,
      html: true,
      markdown: false,
    },
    unocss: true,
    astro: true,
    ignores: [
      'evidence/**',
      'dist/**',
      '.astro/**',
      'public/fonts/**',
      '**/*.md',
    ],
  },
  {
    files: ['tests/**/*.mjs'],
    rules: {
      'test/no-import-node-test': 'off',
    },
  },
)
