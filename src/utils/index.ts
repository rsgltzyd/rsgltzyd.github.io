import type { Post } from '~/types'
import { getCollection } from 'astro:content'
import dayjs from 'dayjs'
import MarkdownIt from 'markdown-it'
import sanitizeHtml from 'sanitize-html'

export async function getPosts() {
  const posts = await getCollection('posts')

  posts.sort((a, b) => {
    const aDate = a.data.modDate ? dayjs(a.data.modDate) : dayjs(a.data.pubDate)
    const bDate = b.data.modDate ? dayjs(b.data.modDate) : dayjs(b.data.pubDate)

    return aDate.isBefore(bDate) ? 1 : -1
  })

  if (import.meta.env.PROD) {
    return posts.filter(post => post.data.draft !== true)
  }

  return posts
}

export async function getNotes() {
  const notes = await getCollection('notes')

  notes.sort((a, b) => {
    const diff = dayjs(b.data.pubDate).valueOf() - dayjs(a.data.pubDate).valueOf()
    if (diff !== 0)
      return diff
    return a.id < b.id ? 1 : -1
  })

  if (import.meta.env.PROD) {
    return notes.filter(note => note.data.draft !== true)
  }

  return notes
}

const parser = new MarkdownIt()
export function getPostDescription(post: Post) {
  if (post.data.description) {
    return post.data.description
  }

  const html = parser.render(post.body || '')
  const sanitized = sanitizeHtml(html, { allowedTags: [] })
  return sanitized.slice(0, 400)
}

export function formatDate(date: Date, format: string = 'YYYY-MM-DD') {
  return dayjs(date).format(format)
}
