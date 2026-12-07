import type { UserConfig } from '~/types'

export const userConfig: Partial<UserConfig> = {
  site: {
    title: '雨霖铃',
    subtitle: 'Typography',
    author: '雨霖铃',
    description: '雨霖铃的个人站点',
    website: 'https://rsgltzyd.github.io',
    socialLinks: [],
    navLinks: [
      { name: '文章', href: '/' },
      { name: '归档', href: '/archive' },
      { name: '分类', href: '/categories' },
      { name: '短文', href: '/notes' },
      { name: '关于', href: '/about' },
    ],
    categoryMap: [],
  },
  appearance: {
    theme: 'system',
    locale: 'zh-cn',
  },
  seo: {
    twitter: '',
  },
  comment: {},
}
