# hemo suite interface

Hemoscout, Hemodock, Hemofiles, Hemovane and HemoGate are one family. `assets/ui.css` and `assets/ui.js` hold everything they
share; an app's own style holds only what is unique to it. Change a shared part here, then sync all five.

## Rules

1. **Load order in `<head>`:** shared style, shared script, app style. The script sets the theme before the first paint.
   Hosts that embed one page use `hemocore.ui.STYLE` and `hemocore.ui.SCRIPT` (`snapshot.py APP --page`). Hosts that serve
   files use `ui.css` and `ui.js` (`--web`).
2. **Colours come from the shared tokens.** No literal colours in app styles, except inside artwork. Both themes must work.
   Surfaces: `--bg --card --sink --raised --track --tint`. Lines: `--line --divider`. Text: `--text --muted --dim`.
   Accent: `--blue` with `--on-blue`. Series: `--blue --purple --cyan --green --orange --red`.
   Meaning: green is fine, orange needs a look, red failed. CPU is blue, memory purple, disk cyan, network green, heat orange.
3. **Identity is the logo and the name,** in lower case. An app does not have its own accent colour.
4. **Header, left to right:** `hc-brand`, `Hemo.nav` or the main search, then `hc-end` with connection state, the app's own
   tools, theme, sign out. Icon buttons there use `Hemo.tool` and always have a name.
5. **Connection state** uses `Hemo.status`: Live, Connecting…, Paused, Offline. The reason goes in an `hc-note`, not in the header.
6. **Navigation** is `Hemo.nav`. On phones it is a bottom bar: up to five views, or four and More. Plain counts hide
   when space is short; a count that needs action gets a tone and stays visible, also on More. No select menus, no second header row.
   More reveals ordinary links. Enter or Space opens the list; Tab and Shift+Tab move normally, and arrow keys, Home and End
   can move within the list. Escape returns focus to More. Activating a link by keyboard also returns focus to More unless
   the destination takes focus; tabbing or clicking away does not move focus back.
7. **Page title** is an `hc-head`: title, short count, then controls on the right. `/` and Ctrl+K focus the search (`Hemo.searchKey`).
8. **One primary button per area.** Destructive ones use `hc-danger` and ask through `Hemo.confirm`, which names the thing
   and repeats the verb on the button. Never the browser's own `confirm` or `alert`.
9. **Feedback:** `Hemo.toast` for a finished action, `hc-note` for a condition that lasts.
10. **Words:** sentence case; "Sign in" and "Sign out"; "Refresh", "Edit", "Delete", "Cancel"; an ellipsis for work in progress.
11. Must work from 320 px, by keyboard, at 200% zoom, and with reduced motion.

## Helpers

`Hemo.icon(name)`, `tool(button, icon, label)`, `theme(button)`, `nav(mount, items)` → `select(id)`, `count(id, n, tone)`, `show(id, on)`,
`status(node, state, text)`, `toast(text, bad)`, `confirm({title, note, items, accept, danger})` → promise of true or false,
`searchKey(inputOrFunction)` handles `/` and Ctrl/Cmd+K without stealing focus from an editor or an open dialog.
To offer search inside a dialog, register its own search input (or a callback that returns it when open); shortcuts from
inside the dialog then target only that input. `/` still types normally when the search field already has focus.
An app adds its own icons with
`Object.assign(Hemo.shapes, {name: path})`. The theme is a cookie, `hemo_theme`, so one choice covers every app on the same host name. It holds
only `auto`, `dark` or `light`; servers must ignore it.

## Tests

`node tests/ui.cjs` and `node tests/browser.cjs` with `playwright-core` resolvable and `CHROMIUM` set.
`SHOTS=DIR` also saves pictures of `tests/gallery.html`.
