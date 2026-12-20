`index.html` now contains the public wedding page and a single-click invitation entrance. The entrance uses the printed invitation's Eastington Park watercolour, bronze lettering and translucent vellum band. Clicking the card or **Open your invitation** releases the band and unfolds the panels before revealing the website. No password or relock control is used.

The artwork reference is recorded in [INVITATION-DESIGN.md](INVITATION-DESIGN.md). The digital band uses the corrected **09.06.27** date. Reduced-motion visitors enter immediately after the same click. Keyboard focus moves into the wedding content. Section links and private RSVP amendment links open directly at their destination; without JavaScript, the wedding content is readable immediately.

Run `npm.cmd run dev:admin` and open `http://127.0.0.1:4173/` for the entrance. Use `http://127.0.0.1:4173/rsvp-preview#rsvp` for the working RSVP form, and `http://127.0.0.1:4173/admin/` for the local guest and seating workspace. Use these HTTP addresses rather than `file:///` so the RSVP form can connect to the local preview API. The preview server disables caching.

Edit `_preview/index.html` for the wedding page, `_preview/lock.html` for entrance markup, `styles/invitation.css` for entrance styling, and `scripts/invitation.js` for its interaction. Then rebuild and check from PowerShell:

```powershell
npm.cmd run build:preview
npm.cmd run test:preview
```

The Places to Stay guide is also included in `scripts/accommodation.js` so it can update older markup. Keep its `accommodationGuideHTML` template and the static accommodation section in `_preview/index.html` in sync; `npm.cmd test` checks both versions. Bump the `data-stay-guide` version in both places when changing a previously published guide. The Booking.com and Airbnb links default to 8-9 June 2027 (the night before); guests adjust dates and numbers on those sites. There are no date/adult controls or individual rental examples on the wedding page. Hotels and inns share one list. Wedding-night venue allocations are described separately. Availability notes are dated snapshots, not live inventory.

On 20 December 2026, browser checks for one room/two adults on 8–9 June 2027 showed rooms or rates on Stonehouse Court’s Bespoke Hotels engine, The Stroud’s Guestline engine, IHG for Holiday Inn Express Gloucester South, and Premier Inn Stroud. Airbnb’s dated search showed the Whitminster canalside bungalow (listing 688173710526348669) and King’s Stanley studio (listing 11547358), among other surrounding-area stays. The same Airbnb results also suggested different dates; these were excluded from the examples. Hotel direct links come from their official sites. The website omits prices and remaining-room counts because they change. No accommodation was reserved.

Commit the source edits and regenerated `index.html` together. The historic `scripts/lock-site.mjs` filename remains as the build entry point, but it now combines ordinary HTML and does not request a password. The entrance is shown again on a fresh visit without a section hash. Optimised cover artwork is in `assets/invitation/`; the complete PDF stays outside the public site.

The wedding page is public. The admin area's separate authentication is unchanged. `robots.txt` and `noindex` continue to request search exclusion.
