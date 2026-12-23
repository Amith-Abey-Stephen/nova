// Saves the demo Ghost as a static site for GitHub Pages. Comments and search read from the live blog,
// subscribe and sign-in are switched off, and search engines are told to skip the copy.
//
// GHOST_URL   the demo Ghost, e.g. http://localhost:2369/nova/
// PUBLIC_URL  where the copy is served; its path must match GHOST_URL's, e.g. https://decoded-cipher.github.io/nova/
// LIVE_URL    the live blog (default https://blog.inovuslabs.org/)
// OUT         output folder (default site); THEME_DIR the theme checkout (default theme)

import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const slash = (u) => u.replace(/\/?$/, '/');
const GHOST = slash(required('GHOST_URL'));
const PUBLIC = slash(required('PUBLIC_URL'));
const LIVE = slash(process.env.LIVE_URL || 'https://blog.inovuslabs.org/');
const OUT = process.env.OUT || 'site';
const THEME = process.env.THEME_DIR || 'theme';

const base = new URL(GHOST);
if (new URL(PUBLIC).pathname !== base.pathname) fail('GHOST_URL and PUBLIC_URL must have the same path.');

// Ghost's own endpoints and feeds, which a static copy cannot serve, and the Markdown copy of each post.
const SKIP = /^(ghost|members|p|email|r|rss|webmentions|unsubscribe|\.ghost|\.well-known)(\/|$)|\.md$/;
const MISSING = `${GHOST}demo-page-that-does-not-exist/`;
const TEXT = /^(text\/|application\/(javascript|json|xml|rss|ld\+json))/;
const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

const seen = new Set();
const queue = [];
const failures = [];
let pages = 0;

// ---------- Crawl ----------

function enqueue(href) {
    const url = new URL(href, GHOST);
    url.hash = '';
    if (!url.href.startsWith(GHOST) && url.href !== GHOST.slice(0, -1)) return;
    if (SKIP.test(url.pathname.slice(base.pathname.length))) return;
    if (seen.has(url.href)) return;
    seen.add(url.href);
    queue.push(url.href);
}

async function visit(url) {
    const res = await fetch(url);
    if (!res.ok && url !== MISSING) {
        failures.push(`${res.status} ${url}`);
        return;
    }
    const type = res.headers.get('content-type') || '';
    const file = url === MISSING ? path.join(OUT, '404.html') : fileFor(url);
    let body;
    if (type.startsWith('text/html')) {
        const html = await res.text();
        links(html).forEach(enqueue);
        body = page(html, url);
        pages += 1;
    } else if (TEXT.test(type)) {
        const css = await res.text();
        if (type.startsWith('text/css')) cssLinks(css, url).forEach(enqueue);
        body = toPublic(css);
    } else {
        body = Buffer.from(await res.arrayBuffer());
    }
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
}

// The query (asset versions) is dropped: GitHub Pages ignores it when serving.
function fileFor(url) {
    const rel = decodeURIComponent(new URL(url).pathname.slice(base.pathname.length));
    return path.join(OUT, rel === '' || rel.endsWith('/') ? `${rel}index.html` : rel);
}

function links(html) {
    const found = [];
    // Stops at & too: share links carry a page's address followed by &amp;text=.
    const absolute = new RegExp(`${escape(base.origin)}${escape(base.pathname)}[^\\s"'<>()\\\\,&#]*`, 'g');
    for (const m of html.matchAll(absolute)) found.push(m[0]);
    for (const m of html.matchAll(/\s(?:href|src|data-[\w-]+)="(\/[^"]*)"/g)) found.push(m[1]);
    for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) {
        m[1].split(',').forEach((part) => found.push(part.trim().split(/\s+/)[0]));
    }
    return found.filter((u) => !u.startsWith('//'));
}

function cssLinks(css, from) {
    return [...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)]
        .map((m) => m[1])
        .filter((u) => !u.startsWith('data:'))
        .map((u) => new URL(u, from).href);
}

// ---------- Page changes ----------

function page(html, url) {
    html = html.replace(/<script[^>]*data-ghost-comments="[^"]*"[^>]*>/, (tag) => {
        const local = tag.match(/data-post-id="([^"]*)"/)?.[1];
        return tag
            .replace(/data-ghost-comments="[^"]*"/, `data-ghost-comments="${LIVE}"`)
            .replace(/data-api="[^"]*"/, `data-api="${LIVE}ghost/api/content/"`)
            .replace(/data-admin="[^"]*"/, `data-admin="${LIVE}ghost/"`)
            .replace(/data-key="[^"]*"/, `data-key="${liveKey}"`)
            .replace(/data-post-id="[^"]*"/, `data-post-id="${liveIdFor.get(local) || ''}"`);
    });
    // Nova's search reads this tag; its results then link to the live blog, which the demo script sends back here.
    html = html.replace(/<script[^>]*data-sodo-search="[^"]*"[^>]*>/, (tag) => tag
        .replace(/data-sodo-search="[^"]*"/, `data-sodo-search="${LIVE}"`)
        .replace(/data-key="[^"]*"/, `data-key="${liveKey}"`));
    // Portal would call the copy's missing members API; Nova's own popups still open.
    html = html.replace(/<script[^>]*portal\.min\.js[^>]*><\/script>/, '');
    const rel = url === MISSING ? '' : new URL(url).pathname.slice(base.pathname.length);
    html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${LIVE}${rel}">`);
    html = toPublic(html);
    html = html.replace('</head>', `${HEAD}</head>`);
    html = html.replace(/<body[^>]*>/, (tag) => `${tag}${BANNER}`);
    return html;
}

function toPublic(text) {
    return text.split(GHOST.slice(0, -1)).join(PUBLIC.slice(0, -1));
}

const BANNER = `<div class="demo-banner">Preview of the new theme, with posts copied from the live blog on ${today}. Subscribe and sign-in are off here. <a href="${LIVE}">Go to the live blog</a></div>`;

const HEAD = `<meta name="robots" content="noindex, nofollow">
<style>
.demo-banner { position: relative; z-index: 60; padding: 8px 16px; background: #15171C; color: #F4F4F1; font: 500 13px/1.45 'Red Hat Text', sans-serif; text-align: center; }
.demo-banner a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.demo-note { position: fixed; left: 50%; bottom: 24px; z-index: 2147483647; transform: translateX(-50%); max-width: calc(100vw - 32px); padding: 10px 16px; border-radius: 8px; background: #15171C; color: #F4F4F1; font: 500 14px/1.4 'Red Hat Text', sans-serif; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25); }
</style>
<script>
(function () {
    var LIVE = ${JSON.stringify(LIVE)};
    var HERE = ${JSON.stringify(PUBLIC)};
    // Live-blog links to posts, topics and writers open the copy instead; images, files and Ghost's own pages stay live.
    var STAY = /^(ghost|members|content|r|p|email)\\//;
    var timer;
    function note() {
        var el = document.querySelector('.demo-note') || document.body.appendChild(document.createElement('div'));
        el.className = 'demo-note';
        el.setAttribute('role', 'status');
        el.textContent = 'Subscribe and sign-in are turned off in this preview.';
        clearTimeout(timer);
        timer = setTimeout(function () { el.remove(); }, 3500);
    }
    document.addEventListener('submit', function (e) {
        if (!e.target.closest('[data-members-form]')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        note();
    }, true);
    document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href]');
        if (!a || a.closest('.demo-banner')) return;
        var href = a.href;
        if (href.indexOf(LIVE) !== 0) return;
        var rest = href.slice(LIVE.length);
        if (STAY.test(rest) || /\\.[a-z0-9]+$/i.test(rest.split(/[?#]/)[0])) return;
        e.preventDefault();
        if (a.target === '_blank') window.open(HERE + rest, '_blank', 'noopener');
        else location.href = HERE + rest;
    }, true);
})();
</script>
`;

// ---------- Helpers ----------

async function contentKey(site) {
    const key = (await text(site)).match(/data-key="([0-9a-f]{26})"/)?.[1];
    if (!key) fail(`No Content API key on ${site}`);
    return key;
}

async function idsBySlug(site, key) {
    const out = new Map();
    for (const kind of ['posts', 'pages']) {
        for (let page = 1; page; ) {
            const body = JSON.parse(await text(`${site}ghost/api/content/${kind}/?key=${key}&fields=id,slug&limit=100&page=${page}`));
            body[kind].forEach((p) => out.set(p.slug, p.id));
            page = body.meta.pagination.next;
        }
    }
    return out;
}

function locs(xml) {
    return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

async function text(url) {
    const res = await fetch(url);
    if (!res.ok) fail(`${res.status} ${url}`);
    return res.text();
}

function escape(s) {
    return s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function required(name) {
    if (!process.env[name]) fail(`Set ${name}.`);
    return process.env[name];
}

function fail(message) {
    console.error(message);
    process.exit(1);
}

// ---------- Run ----------

const liveKey = await contentKey(LIVE);
const localKey = await contentKey(GHOST);
const liveIds = await idsBySlug(LIVE, liveKey);
const localIds = await idsBySlug(GHOST, localKey);
// The import gives posts new IDs; comments belong to the live ones.
const liveIdFor = new Map([...localIds].filter(([slug]) => liveIds.has(slug)).map(([slug, id]) => [id, liveIds.get(slug)]));

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
// Fonts and the comments stylesheet are only named in CSS and data attributes, so copy the theme's assets whole.
await cp(path.join(THEME, 'assets'), path.join(OUT, 'assets'), { recursive: true });

enqueue(GHOST);
enqueue(MISSING);
for (const sitemap of locs(await text(`${GHOST}sitemap.xml`))) {
    locs(await text(sitemap)).forEach(enqueue);
}
while (queue.length) {
    await Promise.all(queue.splice(0, 8).map(visit));
}

await writeFile(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
await writeFile(path.join(OUT, '.nojekyll'), '');

console.log(`Saved ${pages} pages and ${seen.size - pages} other files to ${OUT}/`);
if (failures.length) fail(`These could not be fetched:\n  ${failures.join('\n  ')}`);
