import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import {
  fetchRemoteBranchHead,
  isCodeChange,
  latestPublishedStatus,
  materializeContentSnapshot,
  prepareDeployment,
  shouldSkipDeployment,
  syncLocalContent,
} from '../scripts/publish-context.mjs'

function git(directory, ...args) {
  return execFileSync('git', args, {
    cwd: directory,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

function write(directory, path, content) {
  const target = join(directory, path)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
}

function createRepository() {
  const root = mkdtempSync(join(tmpdir(), 'publish-context-'))
  const remote = join(root, 'remote.git')
  const work = join(root, 'work')
  execFileSync('git', ['init', '--bare', remote], { stdio: 'ignore' })
  execFileSync('git', ['init', '-b', 'main', work], { stdio: 'ignore' })
  git(work, 'config', 'user.email', 'test@example.com')
  git(work, 'config', 'user.name', 'Test')
  git(work, 'remote', 'add', 'origin', remote)
  write(work, 'src/content/notes/one.md', 'one')
  write(work, 'src/content/posts/two.md', 'two')
  git(work, 'add', '.')
  git(work, 'commit', '-m', 'initial')
  git(work, 'push', '-u', 'origin', 'main')
  return { root, remote, work }
}

function createContextBranch(work, files) {
  git(work, 'checkout', '--orphan', 'context')
  git(work, 'rm', '-rf', '--ignore-unmatch', '.')
  for (const [path, content] of Object.entries(files))
    write(work, path, content)
  git(work, 'add', '.')
  git(work, 'commit', '-m', 'context snapshot')
  git(work, 'push', 'origin', 'context')
  git(work, 'checkout', 'main')
  git(work, 'branch', '-D', 'context')
  git(work, 'fetch', 'origin', 'context:refs/remotes/origin/context')
}

test('only main pushes bypass the published-status skip rule', () => {
  assert.equal(shouldSkipDeployment({ eventName: 'push', published: true }), false)
  assert.equal(shouldSkipDeployment({ eventName: 'schedule', published: true }), true)
  assert.equal(shouldSkipDeployment({ eventName: 'repository_dispatch', published: true }), true)
  assert.equal(shouldSkipDeployment({ eventName: 'repository_dispatch', published: true, force: true }), false)
})

test('content-only changes are not code changes', () => {
  assert.equal(isCodeChange(['src/content/notes/one.md', 'trash/notes/old.md']), false)
  assert.equal(isCodeChange(['src/content/notes/one.md', 'src/pages/index.astro']), true)
})

test('latest published status uses the newest matching context', () => {
  const latest = latestPublishedStatus([
    { context: 'pages-content/published', state: 'failure', updated_at: '2026-12-18T00:00:00Z' },
    { context: 'pages-content/published', state: 'success', updated_at: '2026-12-18T00:05:00Z' },
    { context: 'other/check', state: 'success', updated_at: '2026-12-18T00:10:00Z' },
  ])
  assert.equal(latest.state, 'success')
})

test('deploy workflow uses serialized content deployment and recovery triggers', () => {
  const workflow = readFileSync(join(import.meta.dirname, '..', '.github/workflows/deploy.yml'), 'utf8')
  assert.match(workflow, /repository_dispatch:/)
  assert.match(workflow, /types: \[pages-content-published\]/)
  assert.match(workflow, /cron: '\*\/30 \* \* \* \*'/)
  assert.match(workflow, /cancel-in-progress: false/)
  assert.match(workflow, /permissions: \{\}/)
  assert.match(workflow, /statuses: read/)
  assert.match(workflow, /pages: write/)
  assert.match(workflow, /id-token: write/)
  assert.match(workflow, /statuses: write/)
  assert.match(workflow, /context=pages-content\/published/)
  assert.match(workflow, /steps\.content\.outputs\.skip != 'true'/)
  assert.match(workflow, /needs\.build\.outputs\.skip != 'true'/)
  assert.match(workflow, /needs\.deploy\.result != 'success'/)
})

test('context snapshot replaces deleted files and preserves unrelated directories', () => {
  const fixture = createRepository()
  try {
    createContextBranch(fixture.work, {
      'src/content/notes/fresh.md': 'fresh',
    })
    write(fixture.work, 'src/content/notes/stale.md', 'stale')
    write(fixture.work, 'src/content/spec/keep.md', 'keep')
    materializeContentSnapshot(fixture.work, git(fixture.work, 'rev-parse', 'origin/context'))
    assert.equal(readFileSync(join(fixture.work, 'src/content/notes/fresh.md'), 'utf8'), 'fresh')
    assert.equal(existsSync(join(fixture.work, 'src/content/notes/stale.md')), false)
    assert.equal(existsSync(join(fixture.work, 'src/content/notes/one.md')), false)
    assert.equal(readFileSync(join(fixture.work, 'src/content/spec/keep.md'), 'utf8'), 'keep')
  }
  finally {
    rmSync(fixture.root, { recursive: true, force: true })
  }
})

test('missing context fails without clearing local content', () => {
  const fixture = createRepository()
  try {
    assert.throws(
      () => syncLocalContent({ repoDir: fixture.work, branch: 'context' }),
      /does not exist/,
    )
    assert.equal(readFileSync(join(fixture.work, 'src/content/notes/one.md'), 'utf8'), 'one')
  }
  finally {
    rmSync(fixture.root, { recursive: true, force: true })
  }
})

test('prepare falls back to main when context is absent', async () => {
  const fixture = createRepository()
  try {
    const outputs = await prepareDeployment({
      repoDir: fixture.work,
      branch: 'context',
      eventName: 'schedule',
      eventPayload: {},
    })
    assert.equal(outputs.content_source, 'main')
    assert.equal(outputs.used_fallback, 'true')
    assert.equal(outputs.content_sha, git(fixture.work, 'rev-parse', 'HEAD'))
    assert.equal(outputs.skip, 'false')
  }
  finally {
    rmSync(fixture.root, { recursive: true, force: true })
  }
})

test('prepare uses current context head when dispatch payload is stale', async () => {
  const fixture = createRepository()
  try {
    createContextBranch(fixture.work, {
      'src/content/notes/fresh.md': 'fresh',
    })
    const head = fetchRemoteBranchHead(fixture.work, 'origin', 'context')
    const outputs = await prepareDeployment({
      repoDir: fixture.work,
      branch: 'context',
      eventName: 'repository_dispatch',
      eventPayload: { client_payload: { contentSha: '0'.repeat(40) } },
      fetchImpl: async () => new Response(JSON.stringify({ statuses: [] }), { status: 200 }),
    })
    assert.equal(outputs.content_sha, head)
    assert.equal(outputs.content_source, 'context')
    assert.equal(outputs.skip, 'false')
  }
  finally {
    rmSync(fixture.root, { recursive: true, force: true })
  }
})

test('prepare skips a content dispatch already marked published', async () => {
  const fixture = createRepository()
  try {
    createContextBranch(fixture.work, {
      'src/content/notes/fresh.md': 'fresh',
    })
    const head = fetchRemoteBranchHead(fixture.work, 'origin', 'context')
    const outputs = await prepareDeployment({
      repoDir: fixture.work,
      branch: 'context',
      eventName: 'repository_dispatch',
      eventPayload: { client_payload: { contentSha: head } },
      repository: 'rsgltzyd/rsgltzyd.github.io',
      token: 'token',
      fetchImpl: async () => new Response(JSON.stringify({
        statuses: [{
          context: 'pages-content/published',
          state: 'success',
          updated_at: new Date().toISOString(),
        }],
      }), { status: 200 }),
    })
    assert.equal(outputs.skip, 'true')
    assert.equal(existsSync(join(fixture.work, 'src/content/notes/fresh.md')), false)
  }
  finally {
    rmSync(fixture.root, { recursive: true, force: true })
  }
})
