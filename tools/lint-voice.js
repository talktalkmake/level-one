'use strict'
// Fails on phrases that read as machine-written, and warns on rhythms that often do.
//
//   node tools/lint-voice.js [--course] [--lines=<ideas.json>] file.md ...
//   node tools/lint-voice.js --course --changed=origin/main pm-curriculum.md   (added lines only)
const fs = require('fs')
const { execFileSync } = require('child_process')

const FAIL = [
	['stock phrase', /\b(here's the thing|let's be honest|the truth is|at the end of the day|in today's fast-paced|it's worth noting|in essence|a testament to|it's important to remember|it could be said|great question)\b/i],
	['stock word', /\b(delv(e|es|ing)|tapestry|realm|robust|crucial|pivotal|seamless(ly)?|game-changer|empower(s|ed|ing)?|foster(s|ed|ing)?|arguably|perhaps)\b/i],
	['stock verb', /\b(to|can|will|you|we|and) (leverage|navigate|unlock)\b/i],
	['self-answered question', /\b(the|and the) (result|answer|reason|catch|upshot)\?/i],
]
const WARN = [
	['stock word', /\belevat(e|es|ed|ing)\b/i],
	['stock opener', /(^|[.!?]\s+)(ultimately|in short),/i],
	['contrast ("not X, it\'s Y")', /\b(is|are|was|were|it's|that's)(n't| not)\b[^.!?\n]{1,60}[,.;]\s*(it's|it is|they're|that's|you're)\b|\bnot (just|only)\b[^.!?\n]{1,60}\bbut\b|\bless [^.,\n]{1,30}, more\b/i],
	['possible triplet', /\b(\w+ing \w+[^,.\n]{0,25}), (\w+ing [^,.\n]{1,30}),? and (\w+ing)\b/i],
]
const plain = (s) => s.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
const words = (s) => (s.match(/[\w'’]+/g) || []).length

function lint(file, text, { course = false, only = null, keep = [] } = {}) {
	const out = []
	const body = plain(text)
	const say = (level, line, rule, t) => { if (!only || only.has(line)) out.push({ level, file, line, rule, text: t.trim().slice(0, 90) }) }
	// Tom's own lines are his: blank them before any rule reads the text.
	const own = keep.reduce((t, k) => t.split(k).join(k.replace(/[^\n]/g, ' ')), body)
	own.split('\n').forEach((l, i) => {
		for (const [rule, re] of FAIL) if (re.test(l)) say('fail', i + 1, rule, l)
		for (const [rule, re] of WARN) if (re.test(l)) say('warn', i + 1, rule, l)
		if (l.includes('—') && (course || l.startsWith('>'))) say('fail', i + 1, 'em dash', l)
		const n = l.split(/(?<=[.!?])\s+/).filter(Boolean).map(words)
		for (let k = 0; k + 3 < n.length; k++) {
			const run = n.slice(k, k + 4)
			if (Math.min(...run) > 4 && Math.max(...run) - Math.min(...run) <= 3) { say('warn', i + 1, 'four sentences the same length', l); break }
		}
		if (l.trim() && !/^[#>*\-|\d]/.test(l) && /^[^.!?]{1,90}\?/.test(l)) say('warn', i + 1, 'opens with a question', l)
	})
	const dashes = (own.match(/—/g) || []).length
	if (!course && dashes > Math.max(1, Math.floor(words(own) / 500))) say('fail', 1, `${dashes} em dashes in ${words(own)} words`, '')
	return out
}

function changedLines(base, file) {
	const set = new Set()
	let n = 0
	for (const l of execFileSync('git', ['diff', '-U0', `${base}...HEAD`, '--', file], { encoding: 'utf8' }).split('\n')) {
		const h = l.match(/^@@ .*\+(\d+)/)
		if (h) n = Number(h[1])
		else if (l.startsWith('+') && !l.startsWith('+++')) set.add(n++)
	}
	return set
}

if (require.main === module) {
	const args = process.argv.slice(2)
	const opt = (k) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1]
	const keep = opt('lines') ? JSON.parse(fs.readFileSync(opt('lines'), 'utf8')).filter((i) => i.kind === 'line').map((i) => i.verbatim) : []
	const found = args.filter((a) => !a.startsWith('--')).flatMap((f) => lint(f, fs.readFileSync(f, 'utf8'), { course: args.includes('--course'), only: opt('changed') ? changedLines(opt('changed'), f) : null, keep }))
	for (const r of found) {
		console.log(`${r.file}:${r.line} ${r.level}: ${r.rule}${r.text ? `  "${r.text}"` : ''}`)
		if (process.env.GITHUB_ACTIONS) console.log(`::${r.level === 'fail' ? 'error' : 'warning'} file=${r.file},line=${r.line}::${r.rule}`)
	}
	const fails = found.filter((r) => r.level === 'fail').length
	console.log(`${fails} to fix, ${found.length - fails} to look at.`)
	process.exit(fails ? 1 : 0)
}
module.exports = { lint }
