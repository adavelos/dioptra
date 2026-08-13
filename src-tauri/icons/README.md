Icons go here, and the build will not succeed without them.

Put a square PNG of at least 1024×1024 at the project root as `logo.png`, then
run once from the project root:

    npm run tauri icon logo.png

That generates every size and format this directory needs — `32x32.png`,
`128x128.png`, `128x128@2x.png`, `icon.ico` for Windows, `icon.icns` for macOS —
matching the list in `tauri.conf.json`.

The mark in `app/index.html` (the small building glyph in the sidebar) is the
obvious starting point for the artwork.
