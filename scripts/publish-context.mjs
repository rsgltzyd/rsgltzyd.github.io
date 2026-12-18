import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

export const DEFAULT_CONTENT_BRANCH = 'context'
export const PUBLISHED_STATUS_CONTEXT = 'pages-content/published'
export const CONTENT_DIRECTORIES = ['src/content/notes', 'src/content/posts']

function runGit(repoDir, args, options = {}) {
  try {
    const output = execFileSync('git', args, {
      cwd: repoDir,
      encoding: options.buffer ? undefined : 'utf8',
      maxBuffer: 128 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    return options.buffer ? output : output.trim()
  }
  catch (error) {
    const stderr = error.stderr ? error.stderr.toString().trim() : ''
    const detail = stderr || error.message
    throw new Error(`git ${args.join(' ')} failed: ${detail}`, { cause: error })
  }
}

function remoteBranchExists(repoDir, remote, branch) {
  try {
    execFileSync('git', ['ls-remote', '--exit-code', '--heads', remote, branch], {
      cwd: repoDir,
      stdio: 'ignore',
      windowsHide: true,
    })
    return true
  }
  catch (error) {
    if (error.status === 2)
      return false
    throw new Error(`cannot inspect ${remote}/${branch}: ${error.message}`, { cause: error })
  }
}

function ensureInside(rootDir, targetPath) {
  const root = resolve(rootDir)
  const target = resolve(targetPath)
  if (target !== root && !target.startsWith(`${root}${sep}`))
    throw new Error(`refusing to modify path outside repository: ${target}`)
  return target
}

export function resolveContentBranch(environment = process.env) {
  const branch = typeof environment.CONTENT_BRANCH === 'string' ? environment.CONTENT_BRANCH.trim() : ''
  return branch || DEFAULT_CONTENT_BRANCH
}

export function selectContentRevision(headSha, payloadSha) {
  if (typeof payloadSha === 'string' && payloadSha.trim() === headSha)
    return headSha
  return headSha
}

export function latestPublishedStatus(statuses = [], context = PUBLISHED_STATUS_CONTEXT) {
  return [...statuses]
    .filter(status => status && status.context === context)
    .sort((left, right) => Date.parse(right.updated_at || 0) - Date.parse(left.updated_at || 0))[0] || null
}

export function shouldSkipDeployment({ eventName, force = false, published = false }) {
  if (eventName === 'push')
    return false
  if (force)
    return false
  return published
}

export function isCodeChange(files) {
  if (!files.length)
    return true
  return files.some(file => !file.startsWith('src/content/') && !file.startsWith('trash/'))
}

export function detectCodeChange(repoDir, eventName) {
  if (eventName !== 'push')
    return false
  try {
    runGit(repoDir, ['rev-parse', '--verify', 'HEAD^'])
  }
  catch {
    return true
  }
  const changed = runGit(repoDir, ['diff', '--name-only', 'HEAD^', 'HEAD'])
    .split(/\r?\n/)
    .filter(Boolean)
  return isCodeChange(changed)
}

export function fetchRemoteBranchHead(repoDir, remote, branch) {
  if (!remoteBranchExists(repoDir, remote, branch))
    return null
  runGit(repoDir, ['fetch', '--no-tags', '--depth=1', remote, `refs/heads/${branch}:refs/remotes/${remote}/${branch}`])
  return runGit(repoDir, ['rev-parse', '--verify', `refs/remotes/${remote}/${branch}^{commit}`])
}

function listSnapshotFiles(repoDir, revision) {
  const entries = runGit(repoDir, ['ls-tree', '-r', '-z', revision, '--', ...CONTENT_DIRECTORIES])
  return entries
    .split('\0')
    .filter(Boolean)
    .map((entry) => {
      const separator = entry.indexOf('\t')
      const metadata = entry.slice(0, separator).split(' ')
      return {
        type: metadata[1],
        path: entry.slice(separator + 1).replaceAll('\\', '/'),
      }
    })
    .filter(entry => entry.type === 'blob')
}

function stageSnapshot(repoDir, revision, stageRoot) {
  mkdirSync(stageRoot, { recursive: true })
  for (const directory of CONTENT_DIRECTORIES)
    mkdirSync(join(stageRoot, directory), { recursive: true })
  for (const file of listSnapshotFiles(repoDir, revision)) {
    const destination = ensureInside(stageRoot, join(stageRoot, file.path))
    mkdirSync(dirname(destination), { recursive: true })
    const blob = runGit(repoDir, ['show', `${revision}:${file.path}`], { buffer: true })
    writeFileSync(destination, blob)
  }
}

function replaceContentDirectories(repoDir, stageRoot) {
  const backupRoot = join(stageRoot, 'backup')
  const installed = []
  const backups = []
  try {
    for (const directory of CONTENT_DIRECTORIES) {
      const target = ensureInside(repoDir, join(repoDir, directory))
      const staged = join(stageRoot, directory)
      const backup = join(backupRoot, directory)
      mkdirSync(dirname(target), { recursive: true })
      if (existsSync(target)) {
        mkdirSync(dirname(backup), { recursive: true })
        renameSync(target, backup)
        backups.push({ target, backup })
      }
      renameSync(staged, target)
      installed.push(target)
    }
  }
  catch (error) {
    for (const target of installed.reverse()) {
      if (existsSync(target))
        rmSync(target, { recursive: true, force: true })
    }
    for (const entry of backups.reverse()) {
      if (existsSync(entry.backup)) {
        mkdirSync(dirname(entry.target), { recursive: true })
        renameSync(entry.backup, entry.target)
      }
    }
    throw error
  }
}

export function materializeContentSnapshot(repoDir, revision) {
  const stageRoot = ensureInside(repoDir, join(repoDir, `.publish-context-stage-${process.pid}-${Date.now()}`))
  try {
    stageSnapshot(repoDir, revision, stageRoot)
    replaceContentDirectories(repoDir, stageRoot)
  }
  finally {
    if (existsSync(stageRoot))
      rmSync(stageRoot, { recursive: true, force: true })
  }
}

export async function readPublishedStatus({ repository, token, sha, fetchImpl = fetch }) {
  if (!repository || !token || !sha)
    return { checked: false, published: false, status: null }
  const response = await fetchImpl(`https://api.github.com/repos/${repository}/commits/${sha}/status`, {
    headers: {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${token}`,
      'User-Agent': 'rsgltzyd-static-publisher',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })
  if (!response.ok)
    throw new Error(`GitHub status request failed with HTTP ${response.status}`)
  const body = await response.json()
  const latest = latestPublishedStatus(body.statuses || [])
  return {
    checked: true,
    published: latest?.state === 'success',
    status: latest,
  }
}

function eventContentSha(payload) {
  return payload?.client_payload?.contentSha || ''
}

function eventForce(payload) {
  const value = payload?.inputs?.force
  return value === true || value === 'true'
}

export async function prepareDeployment({
  repoDir,
  remote = 'origin',
  branch,
  eventName,
  eventPayload = {},
  repository = '',
  token = '',
  fetchImpl = fetch,
}) {
  const mainHead = runGit(repoDir, ['rev-parse', 'HEAD'])
  const contextHead = fetchRemoteBranchHead(repoDir, remote, branch)
  const contentSource = contextHead ? branch : 'main'
  if (!contextHead && eventName === 'push')
    return prepareMainFallback(repoDir, mainHead, eventName, repository, token, fetchImpl)
  if (!contextHead)
    return prepareMainFallback(repoDir, mainHead, eventName, repository, token, fetchImpl)
  const contentSha = selectContentRevision(contextHead, eventContentSha(eventPayload))
  const published = (await readPublishedStatus({
    repository,
    token,
    sha: contentSha,
    fetchImpl,
  })).published
  const skip = shouldSkipDeployment({
    eventName,
    force: eventForce(eventPayload),
    published,
  })
  if (!skip)
    materializeContentSnapshot(repoDir, contentSha)
  return {
    branch,
    content_sha: contentSha,
    content_source: contentSource,
    code_changed: String(detectCodeChange(repoDir, eventName)),
    used_fallback: 'false',
    skip: String(skip),
  }
}

async function prepareMainFallback(repoDir, mainHead, eventName, repository, token, fetchImpl) {
  const published = (await readPublishedStatus({
    repository,
    token,
    sha: mainHead,
    fetchImpl,
  })).published
  const skip = shouldSkipDeployment({
    eventName,
    published,
  })
  if (!skip)
    materializeContentSnapshot(repoDir, mainHead)
  return {
    branch: 'context',
    content_sha: mainHead,
    content_source: 'main',
    code_changed: String(detectCodeChange(repoDir, eventName)),
    used_fallback: 'true',
    skip: String(skip),
  }
}

export function syncLocalContent({ repoDir, remote = 'origin', branch }) {
  const contextHead = fetchRemoteBranchHead(repoDir, remote, branch)
  if (!contextHead)
    throw new Error(`branch ${remote}/${branch} does not exist; content directories were not changed`)
  materializeContentSnapshot(repoDir, contextHead)
  return contextHead
}

function writeOutputs(outputPath, outputs) {
  if (!outputPath)
    return
  const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`).join('\n')
  appendFileSync(outputPath, `${lines}\n`, 'utf8')
}

function readEventPayload(path) {
  if (!path || !existsSync(path))
    return {}
  return JSON.parse(readFileSync(path, 'utf8'))
}

function parseCommandLine() {
  return parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      'branch': { type: 'string' },
      'remote': { type: 'string' },
      'repo': { type: 'string' },
      'event-name': { type: 'string' },
      'event-path': { type: 'string' },
    },
  })
}

async function main() {
  const { positionals, values } = parseCommandLine()
  const command = positionals[0]
  const repoDir = resolve(values.repo || process.cwd())
  const branch = values.branch || resolveContentBranch()
  const remote = values.remote || 'origin'
  if (command === 'sync') {
    const revision = syncLocalContent({ repoDir, remote, branch })
    console.log(`Synchronized ${relative(repoDir, join(repoDir, 'src/content'))} from ${branch} at ${revision}`)
    return
  }
  if (command === 'prepare') {
    const eventName = values['event-name'] || process.env.GITHUB_EVENT_NAME || ''
    const eventPath = values['event-path'] || process.env.GITHUB_EVENT_PATH || ''
    const outputs = await prepareDeployment({
      repoDir,
      remote,
      branch,
      eventName,
      eventPayload: readEventPayload(eventPath),
      repository: process.env.GITHUB_REPOSITORY || '',
      token: process.env.GITHUB_TOKEN || '',
    })
    writeOutputs(process.env.GITHUB_OUTPUT || '', outputs)
    console.log(JSON.stringify(outputs))
    return
  }
  throw new Error('usage: publish-context.mjs <sync|prepare>')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
