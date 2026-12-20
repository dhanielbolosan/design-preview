---
name: design-preview
description: Brainstorm and iterate on a frontend design as one standalone HTML file, judged in a device-framed preview (desktop, tablet, phone; light and dark; the app's loading, error, empty and success states; a px measure overlay with Tailwind class hints) before building it into the real app. Use this whenever the user wants to mock up, prototype, draft, explore or redesign a page, screen, landing page, portfolio or UI outside the app, wants to see a design across devices or states, asks for a design file or preview file, mentions a design preview.html, or asks to check spacing, padding or measurements of a static design. Also use it to improve, polish or review an existing design file in a design/ folder, even if they don't say "preview".
---

# Design preview

Plan the frontend outside the app first: sketch it as a single HTML page, judge it on every device and in every state, iterate until it holds up, and only then build it into the real app. This skill is the workbench for that loop, not a design generator: the value is in seeing the design honestly and reworking it quickly. The person opens the preview in their browser and refreshes by hand after each edit. There is no server and no live reload; everything works from `file://`.

## The files

Each design gets its own folder under `<project>/design/`, with its own preview:

```
design/
  pricing/
    preview.html            device frame + toolbar for this design
    src/
      pricing.html          the design itself: one self-contained page
      design-preview.js     runtime the design loads
  dashboard/
    preview.html
    src/dashboard.html, src/design-preview.js
```

| File | Who edits it | What it is |
|---|---|---|
| `preview.html` | Copied from `assets/preview.html`; only its `CONFIG` block changes | Device frame plus toolbar. Loads `src/<name>.html` into an iframe by URL. |
| `src/design-preview.js` | Copied verbatim from `assets/design-preview.js`; never edited per project | Runtime the design file loads: applies state and theme, draws the measure overlay. |
| `src/<name>.html` | You, on every request | The design. |

The preview loads the design with `iframe.src` (never a pasted copy), so a refresh always shows the current file.

The runtime sits next to the design because the preview cannot reach into an iframe opened from `file://`; the code has to run inside the design page.

## New design

1. Create `design/<name>/` and `design/<name>/src/`. Copy `assets/preview.html` to `design/<name>/preview.html`, and `assets/design-preview.js` plus `assets/design-starter.html` into `src/` (rename the starter to `<name>.html`).
2. Add `design/` to the project's `.gitignore` if it isn't there (create the file if missing). The drafts are a scratchpad, not source.
3. Define the project's tokens in the design file's `:root` as CSS variables: colors (light and dark), font families, and whatever spacing scale the project uses.
   - If another design in `design/` already defines them, start from those so the designs stay consistent.
   - Otherwise look in the real app: `tailwind.config.*`, `@theme` blocks in CSS, `globals.css` / `app.css` custom properties, font imports in the layout. Copy what exists so the design matches the app it will be built into.
   - If the app has nothing yet (or there is no app), ask the person for colors, fonts and spacing rather than inventing a palette. A short question beats a design they will have to redo.
   - These values belong to the project. The skill's files carry only placeholders.
4. Fill in the `CONFIG` block at the top of `preview.html`'s script:
   - `designFile`: `src/<name>.html`.
   - `urlLabel`: the site's domain or name, shown in the desktop browser bar.
   - `defaultTheme`: the theme the site opens in.
   - `screen.light` / `screen.dark`: the page background and a readable foreground for each theme. The phone status bar and the area behind the page use these, so match the design's `--background` or the phone top shows a seam.
   - `states`: exactly the states this design has (see States).

On later requests for the same design, edit `src/<name>.html`, and update its `CONFIG.states` when the design gains or loses a state.

## Writing the design file

Start from `design-starter.html`. It already has the contract wired in; keep these parts:

- `<script src="design-preview.js"></script>` in `<head>`, loaded synchronously (no `defer`/`async`). It sets `data-theme` and `data-state` before the body renders, so the first paint is already right.
- Web fonts with `display=block`. Swap or fallback display shows a system font first and the text visibly jumps on every refresh.
- Transitions are switched off by the runtime until after the first frame (`:root:not([data-ready])`), so nothing animates into place on refresh. Don't add load-in animations that fight this; if a component needs its own guard, use `:root:not([data-ready])`.
- Theme colors as CSS variables under `:root` and `:root[data-theme="dark"]`. Components use the variables, never raw colors, so the Theme toggle works everywhere.

Keep the file self-contained: inline CSS and JS, images as URLs or data URIs. It should open correctly by double-clicking.

Build it the way the real app will be built. If the app uses Tailwind, write spacing on the Tailwind scale (multiples of 4 px) so the measure tooltip shows clean classes like `p-4`, and treat any `p-[13px]` it reports as a sign to round. If the person names a framework or component library, mirror its structure in the markup so integration is a translation, not a redesign.

## States

The state buttons exist to make the app's implicit state machines visible. Every fetch, form or action in the real app moves through states (idle, loading, failed, done, empty), and most of those never show up in a mockup because the happy path is all anyone draws. The preview lets the person click through each one without a backend.

So the toolbar shows only states the design truly has. Before writing state styles, list the design's state machines and the states each one can be in:

- A data fetch: loaded, loading, error, and empty if the data can be absent (a new account, a search with no hits).
- A form or action: idle, submitting, error, and its success, named for what happened ("Sent", "Signed up", "Saved").
- Anything else stateful the design implies (signed out, offline, permission denied), only if it changes what the page shows.

Then set `CONFIG.states` in that design's `preview.html` to exactly those, `loaded` first. Remove `loading` or `error` if nothing on the page can load or fail; add a success state only when there is an action that can succeed. A button that changes nothing teaches the person to ignore the toolbar.

The preview sets `#state=<name>` on the iframe URL; the runtime puts it on the root element as `<html data-state="loading">`. `loaded` is the normal page and leaves the attribute off. One toolbar state can drive several machines at once (Loading puts every fetch and the form in their busy look); that is fine, as long as each machine shows its own version of it.

Write CSS for each state on every component it applies to:

- **loading**: skeletons in place of content (same size as the real thing, so nothing shifts when it loads), spinners on buttons, disabled inputs.
- **error**: fallbacks where data would be (broken image placeholder, "Couldn't load projects. Retry"), error text on forms.
- **empty / success / others**: what the person sees in that moment of the real app, including the next action to take.

```css
:root[data-state="loading"] .project-card img { /* skeleton */ }
:root[data-state="error"] .project-card img { /* fallback icon */ }
:root[data-state="sent"] .contact-form { /* replaced by confirmation */ }
```

Add a state with an entry like `{ name: "sent", label: "Sent", title: "Contact form after a successful send" }`. When a state needs JavaScript (a form status message, an opened panel), listen for the runtime's event. It fires once when the DOM is ready and again on every state, theme or measure change:

```js
document.addEventListener("previewchange", (event) => {
  const { state } = event.detail; // also theme, measure
  showFormStatus(state === "error" ? "Something went wrong. Try again?" : "");
});
```

## Theme

The preview sets `#theme=light|dark`; the runtime sets `<html data-theme>`. Put the default on the `<html>` tag too so the file looks right when opened directly. If the project has only one theme, still define both blocks or tell the person the Dark button will show the same page.

## Measure overlay

The Measure button adds `&measure` to the hash. The runtime then:

- outlines every gap between siblings in bright red and every padding in dark red, each with a px label;
- dims the page on hover and shows the hovered element's `tag.class`, W × H, and the Tailwind classes that produce its size: `w-*`/`h-*`/`size-*` or `w-full` (for media and controls), text size, leading, weight, padding, margin, gap, rounded.

By default it measures the whole `<body>`, or an open dialog when one is showing. Mark specific regions with `data-measure-root` to limit it to them (useful when a fixed header clutters the overlay). Add `data-measure-size` to an element to make the tooltip report its width and height.

The runtime redraws on resize, font load, click, `toggle`, and transition or animation end. If page script changes layout another way, call `designPreview.redraw()`.

There is intentionally no size marker drawn on images; don't add one.

## Devices

Desktop 1440 × 900 in a browser frame, tablet 820 × 1180 in an iPad frame (a 24 px status bar plus an 820 × 1156 page), phone 390 × 844 in an iPhone frame (a 54 px status bar plus a 390 × 790 page). The preview scales the device to fit the window and sets the iframe size before its `src`, so the design never lays out at the wrong width first. Use real breakpoints in the design's CSS; the iframe width is the viewport width, so media queries behave as on a real device.

## Improving an existing design

When the person asks to improve, polish, review or fix a design that already exists, review it before editing. Read the whole file, then check it against what the preview can show:

- **Spacing**: values off the project's scale (with Tailwind, anything not a multiple of 4 px shows up as `p-[13px]` in Measure). Inconsistent gaps between siblings that should match.
- **States**: components that fetch, submit or can fail but have no `loading` or `error` styling; skeletons that are a different size from the content they stand in for.
- **Theme**: raw colors outside the CSS variables, so Dark breaks; text that fails contrast in either theme.
- **Devices**: layouts that only work at 1440 (overflow, cramped grids, tap targets under 44 px at 390).
- **Refresh twitch**: fonts without `display=block`, load-in animations, or a missing runtime script.

Tell the person the few findings that matter most, fix them in the design file, and say which device, theme and state to look at to see each fix. Keep their structure and content unless they asked for a redesign; an improvement pass that silently rewrites the page is a different request.

## After each edit

Tell the person which file changed and to refresh `design/<name>/preview.html`. Mention any state or token you added so they know to check it. Don't start a server or open a browser on their behalf unless they ask; their loop is edit, refresh, judge.

When the design is approved, integrating it into the real app is ordinary implementation work; the design file is the spec.
