# Nova

The Ghost theme for [Inovus Blogs](https://blog.inovuslabs.org), the writing space of the Inovus Labs community. It needs Ghost 6.

## What it covers

| Page | Template |
| --- | --- |
| Home: the five newest posts up top, the rest in uneven columns with topic buttons, "Load more" and a sidebar, then topics and writers | `index.hbs` |
| Post | `post.hbs` |
| Page (privacy policy, terms) | `page.hbs` |
| About | `page-about.hbs`, used by the Ghost page with the slug `about` |
| Topic: one tag and its posts | `tag.hbs` |
| Writer: one author's profile and posts | `author.hbs` |
| Writers directory | `page-authors.hbs`, used by the Ghost page with the slug `authors` |
| Topics directory | `page-tags.hbs`, used by the Ghost page with the slug `tags` |
| Not found, and other errors | `error-404.hbs`, `error.hbs` |

Shared pieces (header, footer, cards, icons, fonts, the Subscribe and Sign in popup) are in `partials/`. All styles are in `assets/css/screen.css` and all scripts in `assets/js/main.js`, apart from `assets/css/comments.css`, which styles Ghost's comments.

## How content shows up

- **Post cards** show the cover, topic, title, writer, date and reading time. The cover fades into a tint of the topic's colour, and `main.js` cuts out the corner the arrow sits in.
- **The feed** keeps each cover's own shape and balances the columns, once the covers have loaded. On phones it is one column and covers load as the reader scrolls. Without JavaScript it is a plain grid.
- **The topic buttons on the home page** show that topic's posts in place, read from the topic's own page. **Explore by topic** lists every topic with its number of posts, beside a panel in the picked topic's colour with its description (set in Ghost under Tags) and three of its posts, leaving out those at the top of the page when there are enough others. Without JavaScript both are links.
- **From the archive** shows three posts picked at random from the 60 oldest.
- **A post's topic** is its primary tag, the first tag on the post. Its cards, topic page and post header take a tint of the tag's accent colour, set in Ghost under Tags.
- **A topic's page** shows the face of everyone who writes in it beside its number of posts (from its latest 100 posts), those with the most first. Pointing at one names them; clicking opens their page.
- **The About page** takes its headline from the page's Excerpt in Ghost and its text from the page's body. The wall between them is live: faces, topics, the two latest posts and counts. A body section headed "Write for Inovus Blogs" is hidden, because the "Got a story to share?" panel replaces it.
- **Projects, Tutorials and Malayalam** (slugs `project`, `tutorials`, `malayalam`) are labels, not topics: they cut across topics and are never a post's first tag. The Topics page lists them separately under "More ways to browse".
- **The Topics page** is a shelf with a book for each topic in its colour, bigger the more posts it has. Pointing at one opens it to the tag's image and description (set in Ghost under Tags) and its three latest posts. Small screens show a stack of books to tap. Its intro is the page's Excerpt in Ghost; a standard line shows while that is empty.
- **Malayalam posts** are the ones tagged Malayalam. An untagged post whose title is in Malayalam script counts too. They get a "മലയാളം" pill on their cards, Anek Malayalam for Malayalam titles and Noto Serif Malayalam for the text; a title or intro in English keeps the English type.
- **The Writers and Topics pages** build their lists from Ghost's writers and tags. The page's own body is not shown; its title and excerpt are the heading and intro.
- **The top of the Writers page** shows the photos of the writers with the most posts and live counts of writers, posts and topics. Its intro is the page's Excerpt in Ghost; a standard line shows while that is empty.
- **Writer cards** on the Writers page are the writer's photo (or initials), darkening into the colour of the topic most of their posts are in. Along the top are their number of posts, that topic and a "+3" counting their others; above the name is the year of their first post, and hovering slides the name up to show their profile links (set in Ghost under Staff), which touch screens always show. Small screens show the number of posts in place of the year, and phones the first four links. The bio, location and all links are on the writer's own page.
- **Series:** an internal tag whose name starts with `#series-` (for example `#series-cuda`) links the parts of a series. Each part lists the others under "More in this series", in publishing order.
- **More in a topic,** below each post, shows 3 of the posts published just before and after it in its topic, so neighbouring posts show different sets. Parts already listed under the series are left out.
- **Writers and topics with no posts** are left out of those lists.
- **A writer's bio** is hidden if it starts with a link, so a list of URLs never shows as a bio. Website and social profiles from the writer's Ghost profile appear as icon buttons.
- **Quotes** come in Ghost's two styles. A plain quote sits in a soft grey box. The alternative style (press the editor's quote button twice) is a large centred pull quote.
- **Images and galleries** in a post open full screen on click. A gallery pages through its own images, with arrows, the keyboard or a swipe. Click, double-tap or pinch to zoom in, and drag to look around.
- **Code blocks** get a bar showing the language, if the writer set one, and a Copy button.
- **Videos** from YouTube, Vimeo and similar sites fill the text column at their own shape. Upright ones, like YouTube Shorts, stay phone-sized and centred.
- **Fonts** are Special Gothic Expanded One for large headings, Special Gothic for menus, cards and small text, Source Serif 4 for reading and Red Hat Mono for code, with Anek Malayalam and Noto Serif Malayalam for Malayalam. They are served from the theme's `assets/fonts` rather than from Google Fonts. A heading font picked in Ghost's Design settings replaces the first, and a body font replaces Source Serif 4.
- **Light and dark** follow the reader's device setting. The sun and moon button in the header switches between them. A reader's choice is kept in their browser's local storage (`nova-theme`) until they switch back to match their device. Ghost's comments switch along with the page. Ghost's Account page has no dark version. Embeds and anything a writer styles in an HTML card keep their own colours.
- **The Subscribe form** is the first row of the footer on every page, while membership is on and the reader is signed out. The home page has a second, smaller one beside its posts.
- **Subscribe and Sign in** open Nova's own popup and only show when membership is on. Ghost's sign-up and sign-in links (`#/portal/signup`, `#/portal/signin`) and the comments' sign-up buttons open it too. Ghost sends the emails as usual. The Account page for signed-in members is still Ghost's own and follows the accent colour set in Ghost.
- **Comments** are Ghost's, drawn in a frame. Nova adds `assets/css/comments.css` to that frame, along with the page's colour and font tokens, so they match the theme and switch between light and dark. Its rules hang on Ghost's `data-testid` attributes; if a Ghost update renames one, that part falls back to Ghost's own look.
- **Search** opens Nova's own popup from the search button, ⌘K (Ctrl+K on Windows and Linux) or a `#/search` link. It searches post titles, excerpts and writers, lists matching topics and writers too, and loads everything from Ghost's Content API the first time it opens.
- **A writer's page** opens with a band in the colour of the topic they write about most. Below it, for writers with four or more posts, each post is a tile in its topic's colour, by year (the first 100): pointing at one shows its post beside them, and the topics above dim the rest.
- **Got a story to share?**, below the cards on the Writers page, invites people from Kristu Jyoti College to email info@inovuslabs.org. Its text and address are in `partials/write-for-us.hbs`.
- **The logo** is `assets/images/logo.svg`; `favicon.svg`, `icon-32.png` and `apple-touch-icon.png` are the same drawing for browser tabs and home screens. A Publication logo or icon set in Ghost Admin replaces them in the header and the browser tab.
- **The footer** shows the site description, the primary and secondary navigation, the site's social profiles from Ghost's settings and Back to top, then "Inovus Labs IEDC" laid in small square tiles across the full width; the tiles light up in the theme's four colours under the pointer. That name is set in `partials/footer.hbs`.
- **On a post** the header stays in view with a line showing how far the reader is, and an All posts button in place of the menu and Subscribe.

## Working on it locally

This needs Docker and Node 20 or later.

```sh
docker compose -f dev/compose.yaml up -d   # Ghost 6 at http://localhost:2368, with this folder as the theme
node dev/seed.mjs                          # copy the live blog's public content in and switch on Nova
```

The seed script only reads public data from the live blog's Content API: posts, pages, tags, writers' public profiles and site settings. Writers get placeholder emails, and code injection is not copied, so local visits never reach the live site's analytics. Ghost's import turns large centred quotes into plain ones, so the script switches them back afterwards.

On its first run it creates the local owner account and saves the sign-in details in `dev/.env`. Use them for the local admin at http://localhost:2368/ghost. Run it again any time to replace the local content with a fresh copy.

Edits to templates, CSS and JS show up on reload, with no restart needed. The local Ghost has no mail server, so anything that sends an email, such as subscribing, shows an error. To stop Ghost, run `docker compose -f dev/compose.yaml down`. Add `-v` to also delete the local content.

## Making the theme zip

```sh
git archive --format zip -o nova.zip HEAD
```

This packs the committed files only. `dev/` and the git dotfiles are left out (see `.gitattributes`).

To install it, upload `nova.zip` in Ghost Admin under Settings → Design → Change theme. Ghost checks the theme on upload and lists any problems.
