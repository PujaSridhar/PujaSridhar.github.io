---
title: Sample post (delete me)
description: A placeholder that shows how a post is written. It is a draft, so it never appears on the live site.
date: 2026-12-07
tags: [sample, how-to]
draft: true
---

**This is a sample post, not a real one.** It is marked `draft: true`, so it only shows up when you run `npm run dev`, never on the live site. Copy it to start a new post, then delete it.

## How a post works

Each post is one Markdown file in `blog/posts/`. The file name becomes the address:

| File | Address |
|---|---|
| `blog/posts/agent-black-box.md` | `/blog/agent-black-box/` |

The block between the `---` lines at the top is the post's details:

- `title`: the headline, also used for link previews.
- `description`: one or two sentences, shown in the list, in link previews and in the RSS feed.
- `date`: when it was published, as `YYYY-MM-DD`.
- `tags` (optional): like `[agents, python]`.
- `image` (optional): a picture for link previews, like `/blog/images/agent-black-box.png`. Without one, the site's own preview image is used.
- `updated` (optional): a later date, if you revise the post.
- `draft` (optional): `true` keeps it off the live site.

## Code, quotes and images

```python
def hello(name: str) -> str:
    return f"hello, {name}"
```

> A quote looks like this.

Put images in `public/blog/images/` and link them as `![what it shows](/blog/images/file.png)`.

Every heading gets its own link, so you can share a section directly.
