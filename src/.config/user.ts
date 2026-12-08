import type { UserConfig } from '~/types'

export const userConfig: Partial<UserConfig> = {
  site: {
    title: '雨霖铃',
    subtitle: 'Think & Write',
    author: '雨霖铃',
    description: '雨霖铃的个人站点',
    website: 'https://rsgltzyd.github.io',
    socialLinks: [],
    navLinks: [
      { name: '文章', href: '/' },
      { name: '随想', href: '/notes' },
      { name: '关于', href: '/about' },
    ],
  },
  appearance: {
    theme: 'system',
    locale: 'zh-cn',
    // 试用朱雀仿宋（@free-fonts/zhuque-fangsong@1.0.0，上游 TrionesType/zhuque v0.212 prerelease）
    // 切片 WOFF2 自托管于 public/fonts/zhuque-fangsong/，由 LayoutDefault 引入
    fonts: {
      header:
        '"Zhuque Fangsong","HiraMinProN-W6","Source Han Serif CN","Source Han Serif SC","Source Han Serif TC",serif',
      ui: '"Zhuque Fangsong","Source Sans Pro","Roboto","Helvetica","Helvetica Neue","Source Han Sans SC","Source Han Sans TC","PingFang SC","PingFang HK","PingFang TC",sans-serif',
    },
  },
  seo: {
    twitter: '',
  },
  comment: {},
}
