import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import consola from 'consola'
import dayjs from 'dayjs'

createNote()

/**
 * Create a new note for the stream.
 * The file name is the current time, to the minute. Title is omitted.
 */
async function createNote(): Promise<void> {
  consola.start('Ready to create a new note!')

  const isDraft: boolean = await consola.prompt('Is this a draft?', { type: 'confirm', initial: true })

  const now = dayjs()
  const targetDir = './src/content/notes/'
  const fullPath = notePath(targetDir, now.format('YYYY-MM-DD-HHmm'), '.md')

  const frontmatter = getFrontmatter({
    pubDate: now.format('YYYY-MM-DDTHH:mm'),
    draft: isDraft ? 'true' : 'false',
  })

  try {
    fs.writeFileSync(fullPath, frontmatter)
    consola.success('New note created successfully!')

    const open: boolean = await consola.prompt('Open the new note?', { type: 'confirm', initial: true })
    if (open) {
      consola.info(`Opening ${fullPath}...`)
      execSync(`code "${fullPath}"`)
    }
  }
  catch (error) {
    consola.error((error as Error).message || 'Failed to create new note!')
  }
}

function notePath(dir: string, stamp: string, extension: string): string {
  const first = path.join(dir, `${stamp}${extension}`)
  if (!fs.existsSync(first))
    return first

  let index = 2
  let candidate = path.join(dir, `${stamp}-${index}${extension}`)
  while (fs.existsSync(candidate)) {
    index += 1
    candidate = path.join(dir, `${stamp}-${index}${extension}`)
  }
  return candidate
}

function getFrontmatter(data: { [key: string]: string }): string {
  const frontmatter = Object.entries(data)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n')

  return `---\n${frontmatter}\n---`
}
