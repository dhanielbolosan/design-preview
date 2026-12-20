# design-preview

A Claude Code skill for sketching and iterating on a frontend design before you build it. Claude writes the design as one standalone HTML file, and you judge it in a preview page that opens straight from disk. No build step, no server; refresh after each edit.

## Features

- **Devices**: desktop 1440 × 900 in a browser frame, tablet 820 × 1180 in an iPad frame, phone 390 × 844 in an iPhone frame.
- **Light and dark** themes.
- **States**: click through the app's loading, error, empty and success states without a backend. The toolbar only shows states the design really has.
- **Measure**: gaps and padding drawn in red with px labels. Hover an element for its size and the Tailwind classes behind it (`p-4`, `gap-6`, `text-sm`).
- **No twitch on refresh**: nothing animates or reflows when you reload.

## Install

```sh
git clone https://github.com/dhanielbolosan/design-preview.git ~/code/design-preview
ln -s ~/code/design-preview/design-preview ~/.claude/skills/design-preview
```

## Use

Ask in plain words, in any project:

- "Mock up the pricing page before I build it. Plans come from an API."
- "Add a newsletter signup to the landing design and let me see the success state."
- "Polish the dashboard design, the spacing feels off on tablet."

Each design gets its own folder, gitignored:

```
design/
  pricing/
    preview.html          open this in your browser
    src/
      pricing.html        the design Claude edits
      design-preview.js   runtime the design loads
```

Colors, fonts and spacing come from your app (Tailwind config, CSS variables). If there's no app yet, Claude asks.

## Examples

- `examples/portfolio/preview.html`
- `examples/landing/preview.html`
- `examples/todo/preview.html`
