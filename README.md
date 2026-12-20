# design-preview

A skill for designing frontends outside the app first. Claude drafts the design as one standalone HTML file; you open a preview page that shows it on desktop, tablet and phone, in light and dark, in every loading and error state, with a pixel measure overlay. When the design looks right on every device and in every state, you build it into the real app.

No build step, no dev server, no live reload. Open the files from disk and refresh after each edit.

## Try the examples

Each example has its own preview. Open one in your browser:

| Design | Open | Extra state |
|---|---|---|
| Portfolio | `examples/portfolio/preview.html` | Sent (contact form) |
| Landing page for an AI meeting-notes app | `examples/landing/preview.html` | Signed up |
| To-do app with a task details panel | `examples/todo/preview.html` | Empty, Saving, Save failed, Saved |

Use the toolbar at the bottom:

- **Desktop / Tablet / Phone**: 1440 × 900, 820 × 1180, 390 × 844.
- **Light / Dark**: switches the theme.
- **Loaded / Loading / Error** plus any states the design adds: switches the page between states without a backend.
- **Measure**: gaps in bright red and padding in dark red, each with its px value. Hover an element to see its size and the Tailwind classes that produce it (`p-4`, `gap-6`, `text-sm`, `rounded-lg`, ...).

## Install

Clone the repo and link the skill into your personal skills folder:

```sh
git clone <this-repo> ~/code/design-preview
ln -s ~/code/design-preview/design-preview ~/.claude/skills/design-preview
```

Or copy the `design-preview/` folder there.

## Use

Ask in plain words, in any project:

- "Mock up the pricing page before I build it. Plans come from an API, so show loading and error."
- "Draft a portfolio homepage I can preview on phone and desktop, light and dark."
- "Add a newsletter signup to design/landing.html, and let me see the success state."
- "Polish design/dashboard.html, the spacing feels off on tablet."

On first use in a project the skill:

1. Creates `design/<name>/` with `preview.html`, plus `src/<name>.html` and `src/design-preview.js`, and adds `design/` to `.gitignore`.
2. Pulls colors, fonts and spacing from your app (Tailwind config, CSS variables, font imports), or asks you for them if there's no app yet. Nothing about the look is hardcoded in the skill.
3. Fills in that preview's config: site name, default theme, status-bar colors, states.

After that, Claude edits `src/<name>.html` and you refresh `design/<name>/preview.html`.

## How it works

```
design/
  pricing/
    preview.html          device frame + toolbar; loads src/pricing.html in an iframe
    src/
      pricing.html        the design: one self-contained page
      design-preview.js   runtime the design loads; never edited per project
```

- Every design gets its own preview. The preview sets the iframe URL to `src/pricing.html#state=loading&theme=dark&measure`.
- `design-preview.js` sits next to the design because a page opened from disk can't reach into its iframe; loaded in the design's `<head>`, it puts the state and theme on the root element (`<html data-state="loading" data-theme="dark">`) before the first paint, and draws the measure overlay.
- The design styles each state with plain CSS, `:root[data-state="loading"] .card { ... }`. For states that need script, it listens for the `previewchange` event.
- Extra states (Sent, Empty, Signed up) are one line in that design's `CONFIG.states`.
- No layout twitch on refresh: transitions stay off until after the first frame, fonts load with `display=block`, and the iframe is sized before it gets its `src`.

## Repo layout

```
design-preview/      the skill
  SKILL.md           instructions Claude follows
  assets/            preview.html, design-preview.js, design-starter.html (copied into projects)
examples/            three demo designs, each with its own preview
```
