# Annotate

Yet another annotate application — a fast, **100% client-side** image annotation tool. Paste a screenshot, mark it up with text / rectangles / arrows / lines, then copy the result straight back to your clipboard for Slack, Linear, etc. Nothing is uploaded anywhere.

![Annotate screenshot](screenshot.png)

## Flow

1. Take a screenshot (to clipboard).
2. Open the app and press <kbd>⌘V</kbd> / <kbd>Ctrl+V</kbd> to paste it.
3. Annotate — every shape stays editable (move, resize, recolor, delete).
4. Click **Copy to clipboard** (or <kbd>⌘C</kbd>) and paste it wherever you need.

## Tools & shortcuts

| Key | Tool |
| --- | --- |
| `V` | Select / move |
| `T` | Text |
| `R` | Rectangle |
| `A` | Arrow |
| `L` | Line |

- **Color**: pick a preset swatch or a custom color. Changing color recolors the selected shape too.
- **Size slider**: stroke width for shapes, font size for text.
- **Edit text**: double-click a text annotation.
- **Move endpoints**: select an arrow/line to drag its end handles.
- **Delete**: <kbd>Del</kbd> / <kbd>Backspace</kbd> on the selected shape.
- **Undo**: <kbd>⌘Z</kbd> / <kbd>Ctrl+Z</kbd>.
- **Download**: save the annotated image as a PNG.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build into dist/
```

Clipboard read/write needs a secure context — `localhost` and any HTTPS deployment both qualify.

## Docker

The app ships as a static nginx image. Pushing a semver tag (`vX.Y.Z`) builds and publishes it to GHCR via GitHub Actions, tagged with the same version.

```bash
# Build & run locally
docker build -t annotate .
docker run --rm -p 8080:80 annotate   # http://localhost:8080

# Or pull a published release
docker run --rm -p 8080:80 ghcr.io/rostislavjadavan/annotate:1.0.0
```

## Stack

Vite · React · TypeScript · [Konva](https://konvajs.org/) (`react-konva`). Static build, deployable to any static host (e.g. Vercel).
