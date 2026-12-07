import type { CollectionEntry } from 'astro:content'

export type Post = CollectionEntry<'posts'>
export type Note = CollectionEntry<'notes'>
export * from './themeConfig.ts'
