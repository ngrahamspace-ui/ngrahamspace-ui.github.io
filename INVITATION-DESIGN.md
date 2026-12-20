# Opening invitation design reference

Reference saved 20 December 2026. The single-click entrance was implemented on 20 December 2026.

## Source and intended use

The printed invitation PDF supplied by the user is the visual reference for the website's entrance. Preserve the recognisable artwork, vellum band and three-panel construction when translating it into motion. The user wants a single click to open the digital invitation when the website password is removed.

The original and rendered pages are retained locally, outside the public repository:

- [Original PDF](.private/invitation-reference/printed-invitation-original.pdf)
- [Page 1: watercolor cover artwork](.private/invitation-reference/page-1.png)
- [Page 2: invitation with its vellum band, as posted](.private/invitation-reference/page-2.png)
- [Page 3: the unfolded three-panel invitation](.private/invitation-reference/page-3.png)

Original supplied file: `C:/Users/NJ_Gr/Downloads/icm_fullxfull.939195278_665215i63ds0o4c4gso0.pdf`.

The entrance now uses optimised images from page 1, editable band text with the corrected date, a vellum-release and unfolding sequence, and a single-click reveal of the wedding page. The password entry and relock control have been removed. See `PREVIEW.md` for current build and preview commands. The sections below retain the visual reference and design rationale.

## What the three pages show

### Page 1: the artwork

Portrait watercolor of Eastington Park, with the pale stone house, slate roofs and chimney pots in the foreground. The lawn and circular fountain lead to the entrance. A small pale-blue car sits on the drive. Trees, fields, distant hills and a bright blue, clouded sky fill the background. The image should supply the digital opening's identity, rather than a generic floral or envelope illustration.

The cover pages measure approximately 150 x 214 mm. Retain the portrait framing and the relationship between the house, lawn and sky.

### Page 2: the posted invitation

The same watercolor, wrapped across its middle with a broad, translucent white vellum band. The house remains visible through the band. Warm bronze/gold lettering reads:

> BELINDA & NICHOLAS
>
> St Michael & All Angels Church

The name and date use widely spaced capitals and numerals. The church name is flowing handwritten script. The vellum's softness and transparency are central to the design.

Date correction: the intended wedding date is **Wednesday 9 June 2027**, as printed on the inner invitation and already used on the website. The band in the supplied PDF reads `09.07.27`; use `09.06.27` in any new digital band. This applies the user's requested July-to-June correction while retaining the established wedding year.

### Page 3: the open invitation

Landscape sheet with three panels and two folds. Visually, the central panel takes approximately half the width, with each side panel taking a quarter. Use this as the layout reference; a precise folding direction has not been confirmed from a physical sample.

- **Centre:** "Together with their families", Belinda & Nicholas, the invitation wording, date, arrival/ceremony times, church address, reception location and a large watercolor view of Eastington Park with soft painted edges.
- **Left:** "Finer details", a watercolor ceremony/reception map with gold heart markers, accommodation information, gifts wording and the RSVP QR code.
- **Right:** "Order of the day", with a thin gold timeline and watercolor illustrations: bow tie, rings, cocktail, place setting, cake, dancing couple, evening food and wedding car.

White paper, dark fine serif text, widely spaced gold headings and handwritten gold accents provide the overall style. The reference feels like printed stationery, with the watercolor giving it warmth and depth.

## Content retained from the inner invitation

- Names: **Belinda & Nicholas** on the stationery. The established website branding uses Nick & Belinda.
- Wedding: **Wednesday 9 June 2027**.
- Ceremony: **12:30 pm**, with arrival by **12:15 pm**.
- Church: **St Michael & All Angels Church, Bussage Hill, Bussage, Stroud, GL6 8AZ**.
- Reception: **Eastington Park, Spring Hill, Stonehouse, GL10 3RY**.
- Accommodation: recommendations on the wedding website, with advance booking encouraged.
- Gifts: presence is the present; optional contributions towards the honeymoon.
- RSVP: through the wedding website; the printed card supplies a QR code.

| Time | Printed order of the day |
| --- | --- |
| 12:15 pm | Guest arrival |
| 12:30 pm | Ceremony |
| 2:00 pm | Drinks and canapés at Eastington Park |
| 3:45 pm | Wedding breakfast and speeches |
| 6:45 pm | Cake cutting |
| 7:15 pm | First dance |
| 9:00 pm | Evening food |
| 1:00 am | Carriages, after midnight on the following day |

Retain this as source content. Reconcile any differences with the current website when implementing, rather than silently overwriting existing event details.

## Proposed single-click opening

1. **Arrival:** show the portrait watercolor invitation, wrapped with its translucent vellum band, floating gently against a quiet paper-toned background. Keep the names, corrected date and church typography recognisable. Provide a clear **Open your invitation** button; the card can activate the same action.
2. **Vellum release:** one click starts the whole reveal. The band slides smoothly down and away, with a small tilt, believable translucency and a soft moving shadow. Keep the underlying watercolor visible through it.
3. **Unfold:** the two side panels open with restrained perspective, hinge shadows and a slight offset in timing. A left/right gatefold is the proposed digital interpretation of the three-panel design, subject to the physical fold reference.
4. **Reveal:** the full inner arrangement appears briefly as a composition. The central invitation comes forward, then the artwork and typography transition smoothly into the wedding website's opening view. Continue into the site automatically as part of the same click.
5. **Final state:** leave a readable, responsive wedding page, with the full details available as normal content. On mobile, adapt the open information into a clear vertical layout rather than forcing three tiny columns onto the screen.

Aim for roughly 2-3 seconds for the full transition, then tune after reviewing a prototype. Use subtle depth, paper edges and shadows to make it tactile. Any background drift or pointer parallax should be small and optional.

## Implementation requirements for the future change

- Treat **one click** as the complete opening action. Keyboard Enter/Space should activate the same real button.
- Use the supplied artwork as the asset source. Keep new date/name text editable in HTML or SVG so the printing typo is not baked into the digital entrance.
- Prepare optimised web images from the approved artwork and retain a high-resolution source. Do not publish the entire source PDF merely to display the entrance.
- Use CSS transforms, transform origins, perspective, opacity and layered shadows for the motion. The current `_preview/lock.html` already has a three-panel animation, but its appearance should be reworked around this reference.
- Honour reduced-motion preferences with a short fade or immediate reveal after the same click. Move keyboard focus into the revealed main content and keep hidden entrance controls out of the tab order.
- Provide a functional reveal if 3D animation is unsupported or assets load slowly. Avoid a second confirmation screen.
- Replace the password UI and its obsolete relock controls together when password removal is requested. The private admin area keeps its separate authentication.

## Current implementation locations

- `_preview/lock.html`: current invitation entry-screen source.
- `index.html`: current published entry-page artifact.
- `_preview/index.html`: wedding-page source and destination for the reveal.
- `PREVIEW.md`: existing build and preview instructions.

When implementation begins, use this reference alongside the original PDF and rendered pages. The watercolor, vellum and folds should read as one continuous invitation-opening sequence.
