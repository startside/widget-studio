# WordPress blog widget: what the prototype tells us

Lou, November 20, 2026, for Camille (issue #105; François: "Un widget blog WordPress REST API permettrait d'y voir plus
clair, pour se donner des idées"). The widget: `wordpress.swa.html` beside this note. Tested on WordPress's own blog,
https://wordpress.org/news, standalone only (try-widget.mjs), in Chrome.

## What it does

- Reads the blog's REST index (`/wp-json/`, falling back to `/?rest_route=/` for a site without pretty permalinks) for
  its name, address and icon, then `/wp/v2/posts?per_page=8&_embed=wp:featuredmedia&_fields=…` (about 150 KB for 8
  posts with their content).
- Shows the newest post with its featured image (else the first picture of its content, else the site's icon), then
  the next posts as a headline and a muted line (date · excerpt). A post opens in the page's reader with its content
  (`openItems`, `prefer: 'reader'`); read state through `readItems`. The site's name is the title, a link to the blog.
- **Write**: a title and a line (or a link), or text dropped on the widget, opens
  `<site>/wp-admin/post-new.php?post_title=…&content=…` in a new tab. The line goes in as one paragraph block (a bare
  link as a link). Nothing is sent to the blog from the widget, nothing is kept, no password.
- Kept in `widget.storage.memory` (the site and posts), asked again when 15 minutes old: a tab switch draws at once.

## CORS: the frame reads the blog directly

wordpress.org/news, asked with `Origin: null` (what a sandboxed frame sends):

```
access-control-allow-origin: null
access-control-allow-credentials: true
access-control-allow-methods: OPTIONS, GET, POST, PUT, PATCH, DELETE
access-control-allow-headers: Authorization, X-WP-Nonce, Content-Disposition, Content-MD5, Content-Type
access-control-expose-headers: X-WP-Total, X-WP-TotalPages, Link
```

Core's `rest_send_cors_headers()` echoes any Origin, `null` included. So the widget fetches straight from the frame
(`WP.via` was `direct` on every run) and only falls back to `widget.fetch` if the browser refuses (a host or security
plugin stripping the headers). **I departed from the brief here** (it said `widget.fetch`): the project's wish is CORS
over our relay whenever a site allows it (APOD, November 19). The relay path is written but was never exercised.

A side gain of direct: the `X-WP-Total` and `Link` headers are exposed, so paging works; `widget.fetch` gives no headers.

## WordPress.com sites (added the same evening: François, "WordPress.com ? API")

- **Reading.** A `*.wordpress.com` address goes straight to WordPress.com's public API: the site's name, address and
  icon from `https://public-api.wordpress.com/rest/v1.1/sites/<host>?fields=ID,name,URL,icon`, its posts from
  `https://public-api.wordpress.com/wp/v2/sites/<host>/posts`, the same shape and the same query (`_embed`, `_fields`)
  as a self-hosted `/wp-json/wp/v2/posts`, so the drawing code is shared. Any other address tries `/wp-json/`, then
  `?rest_route=/`, then WordPress.com's API for that host (a custom domain hosted there).
- **Why not /wp-json on the site itself**: `https://en.blog.wordpress.com/wp-json/` answers a 301 to
  `https://wordpress.com/blog/wp-json/`, another site's API. A `*.wordpress.com` host's own `/wp-json/` can't be
  trusted to be its own.
- **CORS**: both answer a frame. `rest/v1.1` gives `access-control-allow-origin: *` (credentials false); `wp/v2/sites/…`
  echoes `null` with credentials true, as core does. Tested on https://en.blog.wordpress.com: 8 posts, `via: direct`,
  the site's icon from `icon.img` (shot: `shots/try/wordpress-com-light.png`).
- **Write**: `https://wordpress.com/post/<host>?post_title=…&content=…`. From Calypso's source (read on GitHub, not
  tried: it needs a signed-in WordPress.com account): `/post/<site>` redirects to the site's own
  `wp-admin/post-new.php?post_type=post` and "pass[es] along parameters, for example press-this"
  (`client/gutenberg/editor/controller.js`, `addQueryArgs(context.query, url)`; the address from
  `client/state/selectors/get-editor-url.ts`). So the same `post_title` and `content` should reach the same core code
  as a self-hosted blog. Signed out, Calypso sends the person to sign in first; whether the query survives that is
  not known.

### Posting on WordPress.com: OAuth2, an app of ours

- WordPress.com has no application passwords; its API takes **OAuth2 tokens** (`Authorization: Bearer`), from an app
  registered at developer.wordpress.com/apps (a name, a redirect URL, "Javascript Origins" for the browser flow). The
  same token reaches Jetpack-connected self-hosted sites through the same API.
- Two flows: the **server flow** (`response_type=code`, the code exchanged for a token with the app's client secret:
  our server, like Google and GitHub today) and an **implicit flow** (`response_type=token`, the token in the redirect's
  fragment, no secret; Automattic's `wpcom-oauth-cors`). Sacha marked the implicit flow medium sure and I didn't
  re-check its docs; from memory, its tokens expire (about two weeks) and there are no refresh tokens, so the person
  would sign in again regularly.
- **What it would mean for Startside**: one app registered by us (François's WordPress.com account, our name and
  icon, `https://startside.app/…` as the redirect: a DEV ONLY localhost redirect while in development). The token held
  **on our server**, as the other connected accounts are (`docs/agents/accounts.md`: several per service, per page),
  with the server flow: no secret in the page, no token in a frame. The implicit flow would put the token in the
  page's browser storage, which our accounts don't do.
- **For a widget**, the good news is that **a Bearer token is exactly what `data-key-for` adds**: a
  `data-key-for="https://public-api.wordpress.com"` setting would carry it, if the host could fill that key from a
  connected account instead of a typed one (today the person types the key). What's still missing is the same as for
  a self-hosted blog: POST through `widget.fetch` (`POST /wp/v2/sites/<host>/posts`, a JSON body, `Content-Type`, the
  201 kept). And the scope: a token for one blog (the default) or all the person's blogs (`scope=global`).

## What SWA lacks to post directly

1. **The scheme.** An application password is HTTP Basic: `Authorization: Basic base64(user:password)`. `data-key-for`
   (5.3, 8.2) only ever adds `Authorization: Bearer <key>`, which core's application passwords don't accept (Bearer is
   what JWT/OAuth plugins read). It would need a scheme on the declaration, e.g. `data-key-scheme="basic"` with the
   key typed as `user:password` (or two fields), the host encoding it.
2. **POST.** `widget.fetch` is GET only (8.2: another method rejects with a `TypeError`). Creating a draft is
   `POST /wp/v2/posts` with a JSON body (`{"title","content","status":"draft"}`); it would need: `method` POST (and
   PUT/PATCH to update a draft), the body passed on, `Content-Type: application/json` sent (today no request header but
   `Accept` goes through), and the answer's status kept: a created post is **201**, and the relay keeps only 200 (8.2:
   "the status 200 for a success (the relay keeps no other)"). The body back gives the draft's `id` and `link`; its edit
   address is `<site>/wp-admin/post.php?post=<id>&action=edit`.
3. **Why not straight from the frame, since CORS allows POST with Authorization?** Because then the widget holds the
   password, which SWA forbids (the widget never sees a key). Posting has to go through the host, which adds the key.
4. **Getting the password without typing it.** WordPress advertises its sign-in flow in the index:
   `authentication["application-passwords"].endpoints.authorization` (here
   `https://wordpress.org/news/wp-admin/authorize-application.php`). The person approves there and is sent back to a
   `success_url` with `user_login` and `password`. A frame can't be that return address; the host would have to run the
   flow and keep the password as the key. Nothing in SWA today lets a widget ask the host to start such a flow.
5. **Abuse.** A relay that POSTs with a person's key is a stronger tool than a GET relay: limited to the key's own
   origin (as 8.2 already says), and probably to actions the person confirms.

## What the REST API gives (public, no auth)

- The index: `name`, `description`, `url` (where wp-admin lives), `home`, `site_icon_url` (here
  `https://s.w.org/images/wmark.png`), `namespaces`, the application-passwords endpoint.
- Published posts with `_embed` (featured media with sizes, author, terms), `_fields` to trim, `X-WP-Total` for counts.
- Categories (`/wp/v2/categories`), tags (`/wp/v2/tags`), media (`/wp/v2/media`): public lists. Not asked for here.
- **Drafts, pending and private posts need auth** (`status=draft` asks for `edit_posts`; without it core answers 400
  `rest_invalid_param` or 401): from WordPress's docs, not tried (we have no blog to sign in to).

## Smaller things the prototype ran into

- **The title bar's icon can't be the blog's**: `setIcon` only takes an image of the host's widget directory (7.4). The
  file's own icon (a pen) shows; the site's icon is used inside, in place of a missing picture.
- **The host's `li` bullet and indent** (xwa.css gives every `li` a square and 12px) had to be undone for an
  edge-to-edge list; and **`ext-link`** (spec: headlines SHOULD carry it) puts the "opens elsewhere" mark on every
  row, which PATTERNS.md says not to copy. I left the class off; read state still works (the first link is the key).
- **`Blog` not `Blog:`**: the brief said "Blog:", spec 5.2 says no colon in a label (the host adds one).
- `window.open` from the Write button opens the editor (popups are allowed in a widget's frame, except a received
  copy's: there Write would do nothing, unhandled).

## Not checked

- **The editor's prefill on a real WordPress**: `post-new.php` reads `post_title`, `content` and `excerpt` from the
  address (core's `get_default_post_to_edit`), and the block editor should show the paragraph block; not seen, no blog
  of ours to sign into. Needs a test blog.
- The `?rest_route=` fallback and the relay fallback (wordpress.org answers both ways directly).
- A real drag across the frame (only a synthetic `drop` event with text), framed in Startside, Firefox, Safari, a phone,
  a received copy.

Requests to wordpress.org: two by hand (`curl`, the index and the posts, `User-Agent: startside/0.1`), then two per
widget run over six runs: fourteen in all, a few more than "a handful".
