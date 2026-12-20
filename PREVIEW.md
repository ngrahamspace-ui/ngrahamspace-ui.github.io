The live index.html is an encrypted invitation entry page. The password opens a brief three-panel invitation animation before showing the wedding page. Reduced-motion visitors enter immediately, and the password can be shown or hidden while typing.

The next opening-page design reference is recorded in [INVITATION-DESIGN.md](INVITATION-DESIGN.md): the supplied watercolor invitation, translucent vellum band and three panels with two folds. The intended future entrance is a single-click band-release and unfolding animation. Password removal is a later activation step; the reference update does not change the current entry behavior.

For the current working website and RSVP form, run `npm.cmd run dev:admin` and open `http://127.0.0.1:4173/rsvp-preview#rsvp`. Open `http://127.0.0.1:4173/admin/` for the local guest and seating workspace. Use these HTTP addresses rather than opening `index.html` through `file:///`: the file is the generated password entry page, and local file URLs cannot connect the RSVP form to the preview API. The preview server reads the current source on every request and disables caching.

Edit `_preview/index.html` for the wedding page, or `_preview/lock.html` for the invitation entry screen. Then rebuild from PowerShell:

```powershell
Read-Host 'Preview password' | node scripts/lock-site.mjs
```

Commit the source edits and regenerated index.html together. Styling and main.js remain editable in their usual locations. Visitors enter the password each time they reload; “Lock preview” returns to the maintenance screen.

This is a casual preview lock on static hosting. The repository, its history, and image URLs can still be public. A short numeric password can be guessed offline. Do not use this to protect sensitive information; use authenticated server hosting for private access. robots.txt and noindex request search exclusion, rather than enforcing it.
