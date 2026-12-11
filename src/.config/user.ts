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
    // 试用朱雀仿宋（@chinese-fonts/zqfs@3.0.0，cn-font-split 按字频分片，上游 TrionesType/zhuque v0.212 prerelease）
    // 切片 WOFF2 自托管于 public/fonts/zhuque-fangsong/，由 LayoutDefault 引入
    // 西文/中文分流：不含 CJK 的西文字体（Georgia / Times New Roman；Source Sans Pro / Roboto / Helvetica）放在栈前，
    // "Zhuque Fangsong" 放在其后、其他中文字体之前。浏览器按字符逐个匹配：拉丁字母走西文字体，汉字落到朱雀仿宋。
    fonts: {
      header:
        'Georgia,"Times New Roman","Zhuque Fangsong","STFangsong","FangSong","Songti SC","HiraMinProN-W6","Source Han Serif CN","Source Han Serif SC","Source Han Serif TC",serif',
      ui: '"Source Sans Pro",Roboto,Helvetica,"Helvetica Neue","Zhuque Fangsong","STFangsong","FangSong","Songti SC","STSong","Source Han Serif SC","Source Han Sans SC","Source Han Sans TC","PingFang SC","PingFang HK","PingFang TC",sans-serif',
    },
  },
  seo: {
    twitter: '',
  },
  comment: {},
}
