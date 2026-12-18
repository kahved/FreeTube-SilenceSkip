import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const fork = 'kahved/FreeTube-SilenceSkip-Tabs'
const upstream = 'FreeTubeApp/FreeTube'
const releases = 'https://github.com/' + upstream + '/releases/tag/'

export function selectRelease(items, installed) {
  const version = installed.match(/^(\d+\.\d+\.\d+)-skip\.\d+$/)
  if (!version) throw new Error('Unknown local version format')
  const compare = new Intl.Collator('en', { numeric: true }).compare
  const tags = items.filter(r => !r.draft && /^v\d+\.\d+\.\d+(-beta)?$/.test(r.tag_name))
    .map(r => r.tag_name)
  if (!tags.length) throw new Error('No numbered FreeTube releases found')
  // The official project marks its numbered beta releases as pre-releases.
  const rank = tag => tag.replace(/-beta$/, '') + (tag.endsWith('-beta') ? '.0' : '.1')
  const latest = tags.sort((a, b) => compare(rank(b), rank(a)))[0]
  const base = 'v' + version[1]
  const current = tags.includes(base + '-beta') ? base + '-beta' : base
  return { current, latest, newer: compare(rank(latest), rank(current)) > 0 }
}

export function alreadyReported(issues, title) {
  return issues.some(issue => !issue.pull_request && issue.title === title)
}

function run(command, ...args) {
  return execFileSync(command, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
}

function git(...args) {
  return run('git', ...args)
}

function api(path) {
  return JSON.parse(run('gh', 'api', 'repos/' + path))
}

function report(line) {
  console.log(line)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n')
}

function conflicts(ref) {
  try {
    git('merge-tree', '--write-tree', '--name-only', '-z', 'HEAD', ref)
    return []
  } catch (error) {
    if (error.status !== 1 || !error.stdout?.includes('\0')) throw error
    return error.stdout.split('\0\0')[0].split('\0').slice(1).filter(Boolean)
  }
}

function section(name, files) {
  const list = files.slice(0, 50).map(file => '- `' + file.replace(/[^a-zA-Z0-9._/ -]/g, '_') + '`')
  if (files.length > 50) list.push('See the comparison for the complete list.')
  return ['### ' + name + ' (' + files.length + ')', '', ...list, ''].join('\n')
}

function check() {
  if (process.env.GITHUB_REPOSITORY !== fork || process.env.GITHUB_REF !== 'refs/heads/main') {
    throw new Error('This check only runs on the fork main branch')
  }
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const { latest, current, newer } = selectRelease(api(upstream + '/releases?per_page=100'), pkg.version)
  const enabled = api(fork).has_issues
  report('## FreeTube upstream check\n\nLocal package `' + pkg.version + '` · [Latest ' + latest + '](' + releases + latest + ')')
  if (!enabled) report('Issues are disabled. Enable them in Settings → General → Features to receive update issues.')
  if (!newer) return report('No newer numbered release found.')

  // Fetch objects only. Do not check out or execute upstream code.
  git('fetch', '--no-tags', 'https://github.com/' + upstream + '.git', 'refs/tags/' + latest)
  const target = git('rev-parse', 'FETCH_HEAD^{commit}').trim()
  const base = git('merge-base', 'HEAD', target).trim()
  if (base === target) return report('This release is already in main.')
  const changed = ref => git('diff', '--name-only', '-z', base, ref).split('\0').filter(Boolean)
  const files = changed(target)
  const ours = new Set(changed('HEAD'))
  const overlap = files.filter(path => ours.has(path))
  const blocked = conflicts(target)
  const title = 'Review FreeTube ' + latest
  const body = [
    '[Release notes](' + releases + latest + ') · [Full upstream diff](https://github.com/' + upstream + '/compare/' + base + '...' + target + ')',
    'Installed base ' + current + ' · [Checked main](https://github.com/' + fork + '/commit/' + git('rev-parse', 'HEAD').trim() + ')',
    section('Textual merge conflicts', blocked),
    section('Files changed on both sides', overlap),
    section('Upstream changes since the common ancestor', files),
    'Review playback, settings, packaging and tests manually. A clean merge does not guarantee compatibility. No branch or pull request was created.'
  ].join('\n\n')
  report(body)
  if (!enabled) {
    console.warn('::warning::New FreeTube release found. Issues are disabled on this fork.')
    return
  }
  const pages = JSON.parse(run('gh', 'api', '--paginate', '--slurp', 'repos/' + fork + '/issues?state=all&per_page=100'))
  if (alreadyReported(pages.flat(), title)) return report('Already reported. No duplicate issue created.')
  const issue = JSON.parse(run('gh', 'api', 'repos/' + fork + '/issues', '--method', 'POST', '-f', 'title=' + title, '-f', 'body=' + body))
  report('Created ' + issue.html_url)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) check()
