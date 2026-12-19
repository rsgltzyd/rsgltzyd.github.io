import type { APIContext } from 'astro'
import type { Note, Post } from '~/types'
import rss from '@astrojs/rss'
import MarkdownIt from 'markdown-it'
import sanitizeHtml from 'sanitize-html'
import { themeConfig } from '~/.config'
import { formatDate, getNotes, getPosts } from '~/utils'

const parser = new MarkdownIt()
const noteParser = new MarkdownIt({ breaks: true })
const { title, description, website, author } = themeConfig.site
const allowedTags = sanitizeHtml.defaults.allowedTags.concat(['img'])
const siteUtcOffset = '+08:00'

export async function GET(_context: APIContext) {
  const [posts, notes] = await Promise.all([getPosts(), getNotes()])
  const items = [
    ...posts.filter(post => post.data.draft !== true).map(getPostItem),
    ...notes.filter(note => note.data.draft !== true).map(getNoteItem),
  ].sort((left, right) => right.pubDate.valueOf() - left.pubDate.valueOf())

  return rss({
    title,
    description,
    site: website,
    items,
    customData: getCustomData(),
  })
}

function getCustomData() {
  const follow = themeConfig.rss.follow
  if (!follow)
    return ''
  const { feedId, userId } = follow
  return `<follow_challenge><feedId>${feedId}</feedId><userId>${userId}</userId></follow_challenge>`
}

function getPostItem(post: Post) {
  const postItem = {
    link: `/posts/${post.id}/`,
    author: post.data.author ?? author,
    content: getPostContent(post),
    title: post.data.title,
    pubDate: post.data.pubDate,
    description: post.data.description,
    customData: post.data.customData,
    commentsUrl: post.data.commentsUrl,
    source: post.data.source,
    enclosure: post.data.enclosure,
  }

  return postItem
}

function getNoteItem(note: Note) {
  const content = getNoteContent(note)
  const link = new URL(`/notes/#note-${note.id}`, website).href
  return {
    title: note.data.title ?? formatDate(note.data.pubDate, 'YYYY-MM-DD HH:mm'),
    link,
    pubDate: getNotePubDate(note),
    description: content,
    content,
  }
}

function getNotePubDate(note: Note) {
  const localDateTime = formatDate(note.data.pubDate, 'YYYY-MM-DDTHH:mm:ss')
  return new Date(`${localDateTime}${siteUtcOffset}`)
}

function getPostContent(post: Post) {
  const isFullText = themeConfig.rss.fullText
  if (!isFullText)
    return post.data.description
  return sanitizeHtml(parser.render(post.body || ''), { allowedTags })
}

function getNoteContent(note: Note) {
  return sanitizeHtml(noteParser.render(note.body || ''), { allowedTags })
}
