# hub — the link page

One static page that collects every live product, shop and affiliate link in one place.
It is what the Instagram bio points at, so it is built for a phone first.

## Publishing a new link

Open `config.json` and add one line to `links`:

```json
{ "group": "apps", "status": "live", "url": "https://…", "title": "Name", "title_ko": "이름", "desc": "One sentence.", "desc_ko": "한 문장.", "tag": "Free · no upload", "tag_ko": "무료 · 업로드 없음", "icon": "shield" }
```

That is the whole job — the card appears on the next load.

- `status` anything other than `live`, or an empty `url`, and the card is not rendered at all.
  There are no placeholders and no dead links, so half-finished links never reach a visitor.
- `group` must be one of the ids in `groups` (`apps`, `store`, `picks`). A group with no live
  links disappears, heading included.
- `icon` is one of `shield`, `table`, `bag`, `pdf`, `qr`, `tag`, `link`.
- Korean text falls back to the English string when `…_ko` is missing.

Planned slots and their ready-to-paste lines are under `_planned`.

## Files

    index.html          the page (no build step)
    assets/styles.css   all styling, light and dark
    hub.js              reads config.json and renders it
    config.json         the only file to edit day to day
    assets/mark.svg     logo / favicon
    assets/card.png     1200×630 social card
    tools/preview.py    screenshot it at phone and desktop size
    tools/make_images.py  re-render card.png and touch.png

## Local check

    python3 tools/preview.py

Writes screenshots to `tools/shots/` and prints the rendered card titles.
