'use strict'
/**
 * Turns pm-curriculum.md into the static site in docs/.
 * Edit the Markdown, never docs/. Run: node tools/build-site.js
 * Pages are split on "## " headings; a missing or renamed heading stops the build.
 */
const fs = require('fs'), path = require('path')
const { marked } = require('./marked.min.js')
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'docs')
const DOMAIN = 'levelone.hartops.com', SITE = `https://${DOMAIN}`
const HEADLINE = 'Back to Basics' // The big title on the homepage.
const SIGNUP_URL = '' // Paste the Substack address here. The sign-up block stays hidden while this is empty.

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const slug = s => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const src = fs.readFileSync(path.join(ROOT, 'pm-curriculum.md'), 'utf8').replace(/\r\n/g, '\n')
const [intro, ...chunks] = src.split(/^## /m)
const title = intro.match(/^# (.+)$/m)[1], tagline = intro.match(/^\*(.+)\*$/m)[1]
const sections = new Map(chunks.map(c => {
  const i = c.indexOf('\n')
  return [c.slice(0, i).trim(), c.slice(i + 1).replace(/\n---\s*$/, '').trim()]
}))
const take = h => { if (!sections.has(h)) throw new Error(`Missing section: ${h}`); const b = sections.get(h); sections.delete(h); return b }

const why = take('Why This Course Exists'), who = take('Who This Is For')
const pages = [{ slug: 'how-it-works', title: 'How It Works', desc: 'What you need, and how each week runs.',
  md: `${take('How It Works')}\n\n## Before You Start: Find Out Where You Stand\n\n${take('Before You Start: Find Out Where You Stand')}` }]
const modules = []
for (const h of [...sections.keys()]) {
  const m = h.match(/^Module (\d+): (.+)$/); if (!m) continue
  const body = take(h), q = body.match(/^\*\*The question:\*\* (.+)\n+/)
  if (!q) throw new Error(`No question in ${h}`)
  const p = { n: +m[1], slug: slug(m[2]), title: m[2], desc: q[1], md: body.slice(q[0].length) }
  modules.push(p); pages.push(p)
}
pages.push({ slug: 'finishing', title: 'Finishing', desc: 'Present your project, then work out where you go from here.',
  md: `## Present Your Project\n\n${take('Finishing: Present Your Project')}\n\n## Where You Go from Here: Four Levels\n\n${take('Where You Go from Here: Four Levels')}` })
pages.push({ slug: 'practice-project', title: 'The Practice Project', desc: 'An invented project to use when you don\'t have a live one.', md: take('The Practice Project') })
if (sections.size) throw new Error(`Sections with no page: ${[...sections.keys()].join(', ')}`)

const HEADS = [['The idea.', 'The Idea'], ['Practice.', 'Practice'], ['On your project.', 'On Your Project']]
function render(md, page) {
  md = md.replace(/\(#the-practice-project\)/g, '(/practice-project/)')
  if (page && page.n) {
    for (const [a, b] of HEADS) md = md.replace(new RegExp(`^\\*\\*${a.replace('.', '\\.')}\\*\\* `, 'm'), `## ${b}\n\n`)
    md = md.replace("**You've got it when:**", "## You've Got It When")
    md = md.replace('the practice project', '[the practice project](/practice-project/)')
    md = md.replace(/\bModule (\d+)\b/g, (s, n) => { const t = modules.find(x => x.n === +n); return t ? `[${s}](/${t.slug}/)` : s })
  }
  return marked.parse(md)
    .replace(/<p><strong>Why the company needs this\.<\/strong> ([\s\S]*?)<\/p>/, '<aside class="company"><h2>Why the Company Needs This</h2><p>$1</p></aside>')
    .replace(/(Got It When<\/h2>\s*)<ul>/, '$1<ul class="checks">')
    .replace(/<thead>\s*<tr>\s*(<th[^>]*><\/th>\s*)+<\/tr>\s*<\/thead>/g, '')
    .replace(/<table>/g, '<div class="table" tabindex="0" role="region" aria-label="Table"><table>').replace(/<\/table>/g, '</table></div>')
}

const signup = SIGNUP_URL ? `<section class="band white"><div class="wrap"><h2 style="margin-top:0">Get the Next Lesson by Email</h2><a class="btn" href="${esc(SIGNUP_URL)}">Sign Up on Substack</a></div></section>` : ''
const shell = ({ t, desc, url, cls = '', main }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="author" content="Tom Hart">
<meta name="theme-color" content="#F5FF00">
<meta property="og:title" content="${esc(t)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}${url}">
<link rel="canonical" href="${SITE}${url}">
<link rel="icon" href="/assets/img/hart-ops-logo.svg" type="image/svg+xml">
<link rel="preload" href="/assets/fonts/newsreader.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/pt-serif-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body class="${cls}">
<a class="skip" href="#main">Skip to main content</a>
<header class="site-header"><a class="by" href="https://hartops.com/"><img src="/assets/img/hart-ops-logo.svg" alt="Hart Ops" width="122" height="30"></a></header>
<div class="course-name"><a class="wordmark" href="/">${esc(title)}</a></div>
<main id="main">
${main}
${signup}
</main>
<footer class="site-footer"><div><span>&copy; 2026 Tom Hart</span><a href="https://hartops.com/">Hart Ops</a></div></footer>
</body>
</html>
`
const write = (f, s) => { const p = path.join(OUT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s) }
const item = p => `<li><a href="/${p.slug}/"><span class="n">${p.n || ''}</span><span><span class="t">${esc(p.title)}</span>${esc(p.desc)}</span></a></li>`

fs.rmSync(OUT, { recursive: true, force: true })
fs.cpSync(path.join(ROOT, 'src', 'assets'), path.join(OUT, 'assets'), { recursive: true })
write('CNAME', DOMAIN); write('.nojekyll', '')
write('index.html', shell({ t: `${title}: A Course for Project Managers`, desc: tagline, url: '/', cls: 'home', main: `
<section class="band white"><div class="wrap"><h1>${esc(HEADLINE)}</h1><p class="lede">${esc(tagline)}</p><a class="btn" href="/${modules[0].slug}/">Start with Module 1</a></div></section>
<section class="band"><div class="wrap prose"><h2>Why This Course Exists</h2>${render(why)}</div></section>
<section class="band butter"><div class="wrap prose"><h2>Who This Is For</h2>${render(who)}</div></section>
<section class="band white"><div class="wrap"><h2 style="margin-top:0">The Course</h2><ol class="contents">${pages.map(item).join('\n')}</ol></div></section>` }))
pages.forEach((p, i) => {
  const prev = pages[i - 1], next = pages[i + 1]
  const crumb = p.n ? `Module ${p.n} of ${modules.length}` : 'The course'
  write(`${p.slug}/index.html`, shell({ t: `${p.title} | ${title}`, desc: p.desc, url: `/${p.slug}/`, main: `
<header class="band white"><div class="wrap"><p class="crumb">${crumb}</p><h1>${esc(p.title)}</h1><p class="lede">${esc(p.desc)}</p></div></header>
<div class="band"><div class="wrap"><article class="prose">${render(p.md, p)}</article>
<nav class="pager" aria-label="Course pages">${prev ? `<a href="/${prev.slug}/"><span>Previous</span>${esc(prev.title)}</a>` : ''}${next ? `<a class="next" href="/${next.slug}/"><span>Next</span>${esc(next.title)}</a>` : ''}</nav></div></div>` }))
})
write('404.html', shell({ t: `Page not found | ${title}`, desc: tagline, url: '/404.html', main: `<section class="band white"><div class="wrap"><h1>Page Not Found</h1><p>That page isn't here. <a href="/">Go to the course</a>.</p></div></section>` }))
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', ...pages.map(p => `/${p.slug}/`)].map(u => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}\n</urlset>\n`)
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`)
console.log(`Built ${pages.length + 1} pages, ${modules.length} modules`)
