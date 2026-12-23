// Copies the live blog's public content into the local Ghost from compose.yaml and activates Nova.
// Usage: node dev/seed.mjs   (run again any time to replace the local content with a fresh copy)
//
// Only public data is read, through the Content API: posts, pages, tags, writers' public profiles
// and site settings. Writers get placeholder emails. Code injection is not copied, so local page
// views never reach the live site's analytics.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(here, '.env');

const env = await readEnv();
const SOURCE = trimSlash(env.SOURCE_URL || 'https://blog.inovuslabs.org');
const LOCAL = trimSlash(env.LOCAL_URL || 'http://localhost:2368');

const SETTINGS_TO_COPY = [
    'title', 'description', 'accent_color', 'navigation', 'secondary_navigation', 'timezone', 'locale',
    'twitter', 'facebook', 'linkedin', 'instagram', 'bluesky', 'threads', 'mastodon', 'tiktok', 'youtube',
    'comments_enabled'
];
const USER_FIELDS = [
    'name', 'slug', 'profile_image', 'cover_image', 'bio', 'website', 'location', 'facebook', 'twitter',
    'linkedin', 'instagram', 'bluesky', 'threads', 'mastodon', 'tiktok', 'youtube', 'meta_title', 'meta_description'
];
const POST_FIELDS = [
    'id', 'uuid', 'title', 'slug', 'html', 'feature_image', 'feature_image_alt', 'feature_image_caption', 'featured',
    'visibility', 'created_at', 'updated_at', 'published_at', 'custom_excerpt', 'custom_template', 'canonical_url',
    'meta_title', 'meta_description', 'og_image', 'og_title', 'og_description', 'twitter_image', 'twitter_title',
    'twitter_description', 'show_title_and_feature_image'
];

// ---------- 1. Read the live site ----------

const key = env.SOURCE_CONTENT_KEY || await findContentKey();
console.log(`Reading ${SOURCE}`);
const [settings, tags, authors, posts, pages] = await Promise.all([
    contentApi('settings').then((r) => r.settings),
    contentAll('tags', { filter: 'visibility:[public,internal]' }),
    contentAll('authors', {}),
    contentAll('posts', { include: 'tags,authors', formats: 'html' }),
    contentAll('pages', { include: 'tags,authors', formats: 'html' })
]);
console.log(`  ${posts.length} posts, ${pages.length} pages, ${tags.length} tags, ${authors.length} writers`);

// ---------- 2. Build a Ghost import file ----------

const roleId = objectId();
const allTags = new Map(tags.map((t) => [t.id, t]));
const postsTags = [];
const postsAuthors = [];
const items = [];

for (const [list, type] of [[posts, 'post'], [pages, 'page']]) {
    for (const p of list) {
        const item = { type, status: 'published' };
        for (const f of POST_FIELDS) {
            if (p[f] !== undefined) item[f] = p[f];
        }
        items.push(item);
        (p.tags || []).forEach((t, i) => {
            allTags.set(t.id, allTags.get(t.id) || t);
            postsTags.push({ post_id: p.id, tag_id: t.id, sort_order: i });
        });
        (p.authors || []).forEach((a, i) => postsAuthors.push({ post_id: p.id, author_id: a.id, sort_order: i }));
    }
}

const importFile = {
    db: [{
        meta: { exported_on: Date.now(), version: settings.version ? `${settings.version}.0` : '6.0.0' },
        data: {
            posts: items,
            tags: [...allTags.values()].map((t) => pick(t, ['id', 'name', 'slug', 'description', 'feature_image', 'accent_color', 'visibility', 'meta_title', 'meta_description'])),
            posts_tags: postsTags,
            users: authors.map((a) => ({ id: a.id, email: `${a.slug}@example.com`, status: 'active', ...pick(a, USER_FIELDS) })),
            posts_authors: postsAuthors,
            roles: [{ id: roleId, name: 'Author' }],
            roles_users: authors.map((a) => ({ role_id: roleId, user_id: a.id }))
        }
    }]
};

await mkdir(path.join(here, 'data'), { recursive: true });
const importPath = path.join(here, 'data', 'import.json');
await writeFile(importPath, JSON.stringify(importFile));

// ---------- 3. Load it into the local Ghost ----------

let cookie = '';
console.log(`Waiting for ${LOCAL}`);
await waitForGhost();

const setup = await adminApi('GET', 'authentication/setup/');
if (!setup.setup[0].status) {
    env.LOCAL_EMAIL ||= 'owner@example.com';
    env.LOCAL_PASSWORD ||= randomBytes(18).toString('base64url');
    await writeEnv(env);
    await adminApi('POST', 'authentication/setup/', {
        setup: [{ name: 'Local Owner', email: env.LOCAL_EMAIL, password: env.LOCAL_PASSWORD, blogTitle: settings.title }]
    });
    console.log(`  Created the local owner account (sign-in details are in dev/.env)`);
} else if (!env.LOCAL_EMAIL || !env.LOCAL_PASSWORD) {
    fail('The local Ghost is already set up, but dev/.env has no sign-in for it. Reset it with: docker compose -f dev/compose.yaml down -v');
}

cookie = await signIn();

await adminApi('DELETE', 'db/');
const form = new FormData();
form.append('importfile', new Blob([JSON.stringify(importFile)], { type: 'application/json' }), 'import.json');
const result = await adminApi('POST', 'db/', form);
for (const problem of result.problems || []) {
    console.log(`  Import note: ${problem.message} ${problem.help || ''}`.trimEnd());
}
await waitForPosts(posts.length);
await restoreBigQuotes([...posts.map((p) => ['posts', p]), ...pages.map((p) => ['pages', p])]);

const edits = SETTINGS_TO_COPY.filter((k) => settings[k] !== undefined).map((k) => ({
    key: k,
    value: Array.isArray(settings[k]) ? JSON.stringify(settings[k]) : settings[k]
}));
for (const edit of edits) {
    try {
        await adminApi('PUT', 'settings/', { settings: [edit] });
    } catch (err) {
        console.log(`  Skipped setting ${edit.key}: ${err.message}`);
    }
}

const theme = (await adminApi('PUT', 'themes/nova/activate/')).themes[0];
console.log(`Activated theme "${theme.name}"`);
report('error', theme.errors);
report('warning', theme.warnings);
console.log(`Open ${LOCAL}`);

// ---------- helpers ----------

async function findContentKey() {
    const res = await fetch(`${SOURCE}/`);
    const html = await res.text();
    const match = html.match(/data-key="([a-f0-9]{26})"/);
    if (!match) fail(`No Content API key found on ${SOURCE}. Set SOURCE_CONTENT_KEY in dev/.env.`);
    return match[1];
}

async function contentApi(resource, params = {}) {
    const url = new URL(`${SOURCE}/ghost/api/content/${resource}/`);
    url.searchParams.set('key', key);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url);
    if (!res.ok) fail(`Content API ${resource}: HTTP ${res.status}`);
    return res.json();
}

async function contentAll(resource, params) {
    const out = [];
    for (let page = 1; page; ) {
        const body = await contentApi(resource, { ...params, limit: 100, page });
        out.push(...body[resource]);
        page = body.meta.pagination.next;
    }
    return out;
}

async function adminApi(method, endpoint, body) {
    const headers = { Origin: LOCAL, 'Accept-Version': 'v6.0' };
    if (cookie) headers.Cookie = cookie;
    let payload = body;
    if (body && !(body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
    }
    const res = await fetch(`${LOCAL}/ghost/api/admin/${endpoint}`, { method, headers, body: payload });
    if (res.status === 204) return {};
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) {
        const msg = data.errors ? data.errors.map((e) => `${e.message} ${e.context || ''}`.trim()).join('; ') : text;
        throw new Error(`${method} ${endpoint}: HTTP ${res.status}: ${msg}`);
    }
    return data;
}

async function signIn() {
    const res = await fetch(`${LOCAL}/ghost/api/admin/session/`, {
        method: 'POST',
        headers: { Origin: LOCAL, 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: env.LOCAL_EMAIL, password: env.LOCAL_PASSWORD })
    });
    if (!res.ok) fail(`Signing in to the local Ghost failed: HTTP ${res.status} ${await res.text()}`);
    const session = res.headers.getSetCookie().find((c) => c.startsWith('ghost-admin-api-session='));
    if (!session) fail('Signing in to the local Ghost returned no session cookie.');
    const value = session.split(';')[0];
    // A brand-new session can be refused for a moment, so wait until Ghost accepts it.
    for (let i = 0; i < 10; i++) {
        const me = await fetch(`${LOCAL}/ghost/api/admin/users/me/`, { headers: { Origin: LOCAL, Cookie: value } });
        if (me.ok) return value;
        await sleep(500);
    }
    fail('The local Ghost did not accept the new sign-in session.');
}

async function waitForGhost() {
    for (let i = 0; i < 90; i++) {
        try {
            const res = await fetch(`${LOCAL}/ghost/api/admin/site/`);
            if (res.ok) return;
        } catch {}
        await sleep(2000);
    }
    fail(`No Ghost at ${LOCAL}. Start it with: docker compose -f dev/compose.yaml up -d`);
}

// A large import finishes in the background, so wait until every post is there.
async function waitForPosts(expected) {
    for (let i = 0; i < 90; i++) {
        const body = await adminApi('GET', 'posts/?limit=1&filter=status:published&fields=id');
        const total = body.meta.pagination.total;
        if (total >= expected) {
            console.log(`  Imported ${total} posts`);
            return;
        }
        await sleep(2000);
    }
    fail(`The import did not finish: fewer than ${expected} posts after three minutes.`);
}

// Ghost's HTML import turns the big centred quote (kg-blockquote-alt) into a normal quote. Switch those
// back by matching quotes in order; a post whose quotes don't line up one-to-one is left as imported.
async function restoreBigQuotes(entries) {
    let fixed = 0;
    for (const [resource, source] of entries) {
        const isBig = [...(source.html || '').matchAll(/<blockquote( class="kg-blockquote-alt")?>/g)].map((m) => Boolean(m[1]));
        if (!isBig.includes(true)) continue;
        const local = (await adminApi('GET', `${resource}/slug/${source.slug}/?formats=lexical`))[resource][0];
        const doc = JSON.parse(local.lexical);
        const quotes = doc.root.children.filter((n) => n.type === 'quote' || n.type === 'extended-quote');
        if (quotes.length !== isBig.length) {
            console.log(`  Left the quotes in "${source.slug}" as imported: they did not line up`);
            continue;
        }
        quotes.forEach((n, i) => {
            if (isBig[i]) Object.assign(n, { type: 'aside', version: 1 });
        });
        await adminApi('PUT', `${resource}/${local.id}/`, { [resource]: [{ lexical: JSON.stringify(doc), updated_at: local.updated_at }] });
        fixed++;
    }
    if (fixed) console.log(`  Restored big centred quotes in ${fixed} posts`);
}

function report(kind, list = []) {
    for (const item of list) {
        console.log(`  Theme ${kind} [${item.code || item.rule}]: ${stripTags(item.rule)}`);
        for (const f of item.failures || []) console.log(`      ${f.ref}${f.message ? `: ${f.message}` : ''}`);
    }
}

async function readEnv() {
    const out = {};
    const file = existsSync(envPath) ? envPath : path.join(here, '.env.example');
    for (const line of (await readFile(file, 'utf8')).split('\n')) {
        const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
        if (m) out[m[1]] = m[2];
    }
    return out;
}

async function writeEnv(values) {
    const example = await readFile(path.join(here, '.env.example'), 'utf8');
    const text = example.replace(/^([A-Z_]+)=.*$/gm, (line, k) => `${k}=${values[k] ?? ''}`);
    await writeFile(envPath, text, { mode: 0o600 });
}

function pick(obj, keys) {
    const out = {};
    for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
    return out;
}

function objectId() {
    return randomBytes(12).toString('hex');
}

function trimSlash(url) {
    return url.replace(/\/+$/, '');
}

function stripTags(s = '') {
    return s.replace(/<[^>]+>/g, '');
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function fail(message) {
    console.error(message);
    process.exit(1);
}
