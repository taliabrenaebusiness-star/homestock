# Provision

A household inventory and grocery app that installs on an iPhone Home Screen. No account, no server, no paid services.

## Put it online

This repository's `docs` folder is the built app, served by GitHub Pages at https://taliabrenaebusiness-star.github.io/homestock/. To publish a change, run `npm run build`, replace the contents of `docs` with `dist` (keep `docs/.nojekyll`), and push. To host it elsewhere:

The camera and the install option only work from an `https://` address. The `dist` folder is the finished app: plain files, any static host will do.

- **Netlify Drop:** go to app.netlify.com/drop on a computer and drag in the `dist` folder.
- **GitHub Pages, Cloudflare Pages or similar:** publish the contents of `dist`. All paths are relative, so a sub-folder works.

Then on the iPhone: open the address in **Safari**, tap **Share**, then **Add to Home Screen**, and open Provision from the new icon *before* adding items. The installed app and the Safari tab keep separate data.

Keep the same address when you update. Data belongs to the address, so moving to a new one means exporting a backup and restoring it there.

## Work on the code

```
npm install
npm run dev        # local development
npm test           # logic tests
npm run build      # type-check and create dist/
python3 e2e/make_video.py && npm run e2e   # browser tests with a fake camera (needs Playwright, ffmpeg, Pillow)
```

| Folder | What is there |
|---|---|
| `src/lib` | Data and rules, no interface: stock, dates, barcodes, OCR, lookup, recipes, reminders, backup |
| `src/ui` | Shared interface pieces, camera view, sheet and toast handling |
| `src/screens`, `src/sheets` | Pages and pop-up sheets |

The app was first called HomeStock. The database name, backup marker and web address still use `homestock` on purpose: changing them would disconnect people from their saved data.

## How stock is stored

A **product** is the profile (name, photo, restock level). A **lot** is one batch of it, with its own quantity, dates, price, location and reminders. Scanning a product again adds a lot. Lots merge only when every date matches. Using something takes opened items first, then the earliest date.

## Adding household sync later

- Every change goes through `mutate()` in `src/lib/repo.ts`. That is the one place to attach an upload queue.
- Every record has a globally unique `id` and an `updatedAt`; deletions are kept in `tombstones`.
- `restore(..., 'merge')` in `src/lib/backup.ts` already merges two copies, newest edit winning.
- Still needed: a hosted database, sign-in, household membership, and a rule for two people changing the same quantity at once (send +1 or -1 from `events` rather than the final number).

## Known limits

- **Alerts while closed:** a web app needs a push server for these. Provision shows reminders when opened, and can send them to the Calendar app, which does alert when Provision is closed.
- **Barcode data** is contributed by volunteers. Store-brand, weighed and non-food items are often missing. Name one once and it is remembered.
- **Date reading** works best on clear, flat, printed text. Dot-matrix, embossed, curved or shiny packaging often needs correcting, so every date is confirmed before use.
- **Dates are planning aids, not food safety guarantees.**

Product data: Open Food Facts, Open Products Facts and Open Beauty Facts contributors, Open Database License.
