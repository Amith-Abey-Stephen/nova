# Nova demo

This branch publishes a preview of the Nova theme, with the live blog's posts, to GitHub Pages, so it can be reviewed before it goes live. It holds no theme code: the workflow takes the theme from `ref_2`.

## How it is built

The [Demo workflow](.github/workflows/demo.yml) runs on every push to this branch:

1. It starts a throwaway Ghost ([compose.yaml](compose.yaml)) with `ref_2` as its theme.
2. It copies the live blog's public posts, pages, tags and writers into it with the theme's `dev/seed.mjs`.
3. [snapshot.mjs](snapshot.mjs) saves every page as static HTML and publishes the result.

To rebuild with the latest `ref_2`, re-run the last run: `gh run rerun --repo Amith-Abey-Stephen/nova <run id>`, or **Re-run all jobs** on the run's page in the Actions tab.

## What differs from the live blog

- The posts are a copy from the day of the build. A banner at the top says so.
- Comments are read from the live blog as they are now. Replying needs the live blog.
- Search reads the live blog, and its results open their page in the preview.
- Subscribe and sign-in open but don't send anything.
- Search engines are asked not to index the preview, and each page names its live version as the original.

## Trying it locally

Needs Docker and Node 22.

```sh
git clone --depth 1 --branch ref_2 https://github.com/Amith-Abey-Stephen/nova.git theme
GHOST_URL=http://localhost:2369/nova/ docker compose up -d
printf 'LOCAL_URL=http://localhost:2369/nova\n' > theme/dev/.env
node --import ./origin.mjs theme/dev/seed.mjs
GHOST_URL=http://localhost:2369/nova/ PUBLIC_URL=http://localhost:8099/nova/ OUT=preview/nova node snapshot.mjs
python3 -m http.server 8099 -d preview    # then open http://localhost:8099/nova/
docker compose down -v                    # when done
```
