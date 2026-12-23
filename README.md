# Nova

The Ghost theme for [Inovus Blogs](https://blog.inovuslabs.org), the writing space of the Inovus Labs community. It needs Ghost 6.

## What it covers

| Page | Template |
| --- | --- |
| Home: the three newest posts up top, then the rest in a grid with topic chips and "Load more" | `index.hbs` |
| Post | `post.hbs` |
| Page (privacy policy, terms) | `page.hbs` |
| Topic: one tag and its posts | `tag.hbs` |
| Writer: one author's profile and posts | `author.hbs` |
| Writers directory | `page-authors.hbs`, used by the Ghost page with the slug `authors` |
| Topics directory | `page-tags.hbs`, used by the Ghost page with the slug `tags` |
| Not found, and other errors | `error-404.hbs`, `error.hbs` |

Shared pieces (header, footer, cards, icons, fonts, the Subscribe and Sign in popup) are in `partials/`. All styles are in `assets/css/screen.css` and all scripts in `assets/js/main.js`, apart from `assets/css/comments.css`, which styles Ghost's comments.

## How content shows up

- **Featured posts** get a "Featured" badge on their cards. Use Ghost's Featured switch on a post for this.
- **A post's topic** is its primary tag, the first tag on the post. Its pill takes the tag's accent colour, set in Ghost under Tags.
- **Projects, Tutorials and Malayalam** (slugs `project`, `tutorials`, `malayalam`) are labels, not topics: they cut across topics and are never a post's first tag. The Topics page lists them separately under "More ways to browse".
- **Malayalam posts** are the ones tagged Malayalam. An untagged post whose title is in Malayalam script counts too. They get a "മലയാളം" pill and the Noto Sans Malayalam font for their Malayalam text; a title or excerpt in English keeps the English type.
- **The Writers and Topics pages** build their lists from Ghost's writers and tags. The page's own body is not shown; its title and excerpt are the heading and intro.
- **Writer cards** on the Writers page show the photo, the number of posts, the year of the first post, the two topics most of their posts are in, the profile icons and their latest post. The bio and location are on the writer's own page.
- **Series:** an internal tag whose name starts with `#series-` (for example `#series-cuda`) links the parts of a series. Each part lists the others under "More in this series", in publishing order.
- **More in a topic,** below each post, shows the 4 posts published just before and after it in its topic, so neighbouring posts show different sets. Parts already listed under the series are left out.
- **Writers and topics with no posts** are left out of those lists.
- **A writer's bio** is hidden if it starts with a link, so a list of URLs never shows as a bio. Website and social profiles from the writer's Ghost profile appear as icon buttons.
- **Quotes** come in Ghost's two styles. A plain quote has a blue line on its left. The alternative style (press the editor's quote button twice) is a large centred pull quote.
- **Images and galleries** in a post open full screen on click. A gallery pages through its own images, with arrows, the keyboard or a swipe. Click, double-tap or pinch to zoom in, and drag to look around.
- **Code blocks** get a bar showing the language, if the writer set one, and a Copy button.
- **Videos** from YouTube, Vimeo and similar sites fill the text column at their own shape. Upright ones, like YouTube Shorts, stay phone-sized and centred.
- **Fonts** are Red Hat Display for headings, Red Hat Text for reading and Red Hat Mono for code, with Noto Sans Malayalam for Malayalam. They are served from the theme's `assets/fonts` rather than from Google Fonts. A heading or body font picked in Ghost's Design settings overrides the first two.
- **Light and dark** follow the reader's device setting. The sun and moon button in the header switches between them. A reader's choice is kept in their browser's local storage (`nova-theme`) until they switch back to match their device. Ghost's comments switch along with the page. Ghost's Account page has no dark version. Embeds and anything a writer styles in an HTML card keep their own colours.
- **Subscribe and Sign in** open Nova's own popup and only show when membership is on. Ghost's sign-up and sign-in links (`#/portal/signup`, `#/portal/signin`) and the comments' sign-up buttons open it too. Ghost sends the emails as usual. The Account page for signed-in members is still Ghost's own and follows the accent colour set in Ghost.
- **Comments** are Ghost's, drawn in a frame. Nova adds `assets/css/comments.css` to that frame, along with the page's colour and font tokens, so they match the theme and switch between light and dark. Its rules hang on Ghost's `data-testid` attributes; if a Ghost update renames one, that part falls back to Ghost's own look.
- **Search** opens Nova's own popup from the search button, ⌘K (Ctrl+K on Windows and Linux) or a `#/search` link. It searches post titles, excerpts and writers, lists matching topics and writers too, and loads everything from Ghost's Content API the first time it opens.
- **The footer** shows the site description, the primary and secondary navigation and the site's social profiles from Ghost's settings, with a Back to top button at the bottom.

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
