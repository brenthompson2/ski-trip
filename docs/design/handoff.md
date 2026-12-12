# Trips by BT — design handoff

Source of truth: the design canvas "Trips by BT — Next-gen GUI mockups" (https://claude.ai/artifact/2DyukgCHkd4UqcPMpXT9A8). This file summarizes it. If the two disagree, the canvas wins. The Design System artifact "Trips by BT" (https://claude.ai/artifact/1E7iAnwN1tzPtSJ2jhemqb) documents the original code's tokens.

Status: these are mockups only. No repo code has been changed. The canvas was never rendered in a browser by its author, so treat spacing and clipping as unverified and check against a real build.

## 1. Constraints

- GitHub Pages static site, Vue with no build step. Keep it that way: plain CSS custom properties, no preprocessor, no new dependencies.
- Existing structure: `index.html`, `css/styles.css`, `views/*` (overview, flights, lodging, todos, links, weather, guests, admin, trip-form), `js/*`, `firestore.rules`.
- Per-trip colors and fonts are a planned feature. Everything below is built so trip colors are just a different set of variable values.

## 2. Information architecture

**Mobile (below ~900px):** bottom tab bar with 5 tabs: Overview, Trip, Plan, Links, More.
- Trip is a segmented control over Flights, Stays and Excursions.
- Plan is a segmented control over Todos and Packing.
- Overview shows the timeline below the stat tiles.
- More holds: Weather, Guests, switch trip (Join a trip, New trip), Edit trip details, Appearance, Sign out.
- The Admin tab is removed.

**Desktop (about 900px and wider):** left sidebar (248px) with Overview, Flights, Lodging, Excursions, Guests, Weather, Links, Todos, Packing. Trip switcher at the top of the sidebar. Account row at the bottom (avatar, Sign out, light/dark button; the avatar opens the account popover).

**Breakpoint:** one switch at about 900px. Below it, the mobile layout shows as a centered column of at most about 560px. There is no separate tablet layout.

**Delete trip:** moved from Admin to Edit trip details, in a Danger zone. It requires typing the exact trip name before the button enables. The confirmation lists what is deleted (guests, flights, todos, lodging, links, invite codes).

## 3. Theming

Three independent settings, applied as attributes on the app root:

| Setting | Who controls it | Scope | Storage |
|---|---|---|---|
| `data-theme="light"` or `"dark"` | each user (Light / Dark / System, **System is the default**) | per device | local storage |
| `data-palette="alpine"` etc. | the trip owner | everyone on the trip | field on the trip document, e.g. `palette: "alpine"` |

- **Default palette is Alpine.** Fall back to Alpine when the field is missing.
- Light/dark and palette combine: every palette defines light and dark values.
- Only the owner can write `palette`. This needs a `firestore.rules` change.
- Respect `prefers-color-scheme` when the user's choice is System.

**Rules for using color:**
- Never hard-code a hex in a view. Every color is `var(--…)`. (The pastel guest avatar colors are the one exception: they identify people, not theme.)
- Primary actions use `--action` and `--on-action`. They do **not** use `--accent`.
- Departure labels use `--depart-tint` and `--depart-text`. Arrivals use `--brand-tint` and `--brand-text`.
- `--accent`, `--accent-text`, `--accent-tint` and the `--danger-*` variables are for warnings, errors and destructive actions only. They stay red in every palette so a trip's colors cannot make a destructive action look harmless.
- `--orb` is the decorative circle on the Overview hero card.

**Contrast:** all palettes in light and dark were checked by calculation. Text pairs are at least 4.5:1 and input/button outlines at least 3:1, with these exceptions: the decorative hero circle in the Lagoon dark palette sits at about 3.1:1 against the hero text and 1.7:1 against the hero fill. If the hero layout changes so text overlaps the circle, recheck. Any new palette or color must be rechecked.

### Variable meanings

- `bg` page background. `surface` cards, inputs, sheets. `surface-2` table headers, footers.
- `ink` body text. `ink-2` secondary text. `muted` captions and labels.
- `line` hairlines. `line-strong` input and button borders. `dash`, `dash2` dashed dividers (boarding-pass perforation). `track` progress tracks and segmented-control backgrounds.
- `brand-text` links and brand-colored text. `brand-fill` brand backgrounds (hero card, selected chips). `on-brand` text on `brand-fill`. `brand-tint`, `brand-tint-2` tinted backgrounds and active nav.
- `action`, `on-action` primary buttons and the add (+) buttons.
- `depart-tint`, `depart-text` departure labels.
- `support-*` secondary hue: lodging, roles, coverage bars.
- `bar-partial` partially covered bars on the timeline.
- `overlay` scrim behind dialogs. `orb` hero circle.

### Light values

| Variable | alpine | passport | lagoon | orchid | graphite | terracotta | sage | rosewood |
|---|---|---|---|---|---|---|---|---|
| `--bg` | `#e9f1f9` | `#f3ead2` | `#def2ef` | `#f1ebfa` | `#ececec` | `#f6ebe2` | `#e8eee4` | `#f6e9ec` |
| `--surface` | `#ffffff` | `#fffaf0` | `#ffffff` | `#ffffff` | `#ffffff` | `#fffaf6` | `#fcfdfb` | `#fffafb` |
| `--surface-2` | `#f3f8fc` | `#faf3e1` | `#eef8f6` | `#f8f4fd` | `#f6f6f6` | `#fbf1e9` | `#f2f6ef` | `#fbf1f3` |
| `--ink` | `#1f1f1f` | `#1f1f1f` | `#1f1f1f` | `#1f1f1f` | `#1f1f1f` | `#1f1f1f` | `#1f1f1f` | `#1f1f1f` |
| `--ink-2` | `#4a4a4a` | `#4a4a4a` | `#4a4a4a` | `#4a4a4a` | `#4a4a4a` | `#4a4a4a` | `#4a4a4a` | `#4a4a4a` |
| `--muted` | `#6b6b6b` | `#676767` | `#6b6b6b` | `#6b6b6b` | `#696969` | `#696969` | `#696969` | `#696969` |
| `--line` | `#d4e0ec` | `#e0d3b0` | `#c2e0db` | `#dcd0ef` | `#d6d6d6` | `#e6d2c0` | `#d0dccb` | `#e6ccd3` |
| `--line-strong` | `#84919f` | `#998c67` | `#709792` | `#9b8bb6` | `#909090` | `#a38872` | `#82947c` | `#a68690` |
| `--dash` | `#9fb3c8` | `#b3a26f` | `#7db3ac` | `#a994cd` | `#9a9a9a` | `#b89c86` | `#8fa488` | `#b08c98` |
| `--dash2` | `#c5d3e1` | `#d6c9a2` | `#b3d8d2` | `#cfc0e8` | `#c4c4c4` | `#dcc6b3` | `#bccdb6` | `#d9bcc5` |
| `--track` | `#d9e5f0` | `#e8dcbc` | `#c9e6e1` | `#e1d6f3` | `#dcdcdc` | `#ecd9c9` | `#d6e0d0` | `#ecd5db` |
| `--brand-text` | `#0b2a4a` | `#17492f` | `#00585e` | `#3d2279` | `#111111` | `#6b2e1a` | `#2f4a32` | `#5a1f36` |
| `--brand-fill` | `#0b2a4a` | `#17492f` | `#00585e` | `#3d2279` | `#111111` | `#6b2e1a` | `#2f4a32` | `#5a1f36` |
| `--brand-tint` | `#e1ebf6` | `#e0ecdf` | `#d2eceb` | `#e8defa` | `#ededed` | `#f3e0d4` | `#dde8d9` | `#f1dde3` |
| `--brand-tint-2` | `#cfdff0` | `#cfe0cf` | `#bde3e1` | `#d9c9f4` | `#dedede` | `#ebcdb9` | `#cbdcc5` | `#e8c9d3` |
| `--on-brand` | `#f4f9ff` | `#fffaf0` | `#effaf9` | `#f6f1ff` | `#ffffff` | `#fff8f2` | `#f4f8f2` | `#fff7f9` |
| `--action` | `#1769d1` | `#17492f` | `#00757c` | `#6d3fc7` | `#111111` | `#b5502d` | `#3f6b45` | `#9c2f5a` |
| `--on-action` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` |
| `--depart-tint` | `#dcefe8` | `#f6e3a8` | `#ffeebd` | `#d9f2e7` | `#ffe98a` | `#e6ead6` | `#efe3d0` | `#dfeceb` |
| `--depart-text` | `#14604a` | `#6a4a05` | `#7a4f00` | `#14664a` | `#4d3b00` | `#46521f` | `#6a4a1f` | `#1f5a57` |
| `--support-tint` | `#dcefe8` | `#f6e3a8` | `#ffeebd` | `#d9f2e7` | `#e4e4e4` | `#e6ead6` | `#efe3d0` | `#dfeceb` |
| `--support-text` | `#14604a` | `#6a4a05` | `#7a4f00` | `#14664a` | `#3a3a3a` | `#46521f` | `#6a4a1f` | `#1f5a57` |
| `--support-fill` | `#1f7a5f` | `#a87b10` | `#b27300` | `#1f8a63` | `#555555` | `#5f6e2a` | `#9a7035` | `#2f7673` |
| `--accent` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` |
| `--accent-text` | `#a63a24` | `#a63a24` | `#a63a24` | `#a63a24` | `#a63a24` | `#a63a24` | `#a63a24` | `#a63a24` |
| `--accent-tint` | `#faeeec` | `#faeeec` | `#faeeec` | `#faeeec` | `#faeeec` | `#faeeec` | `#faeeec` | `#faeeec` |
| `--danger-bg` | `#fdf4f1` | `#fdf4f1` | `#fdf4f1` | `#fdf4f1` | `#fdf4f1` | `#fdf4f1` | `#fdf4f1` | `#fdf4f1` |
| `--danger-line` | `#e3bdb3` | `#e3bdb3` | `#e3bdb3` | `#e3bdb3` | `#e3bdb3` | `#e3bdb3` | `#e3bdb3` | `#e3bdb3` |
| `--bar-partial` | `#7fa3c9` | `#7fae8f` | `#4fb0b0` | `#9a7fd4` | `#8a8a8a` | `#c98c6b` | `#8fb08a` | `#c98ba0` |
| `--overlay` | `#7d8a99` | `#8f8566` | `#6d8f8b` | `#8a7fa3` | `#777777` | `#9b8574` | `#7f8f7b` | `#94808a` |
| `--orb` | `#1769d1` | `#a87b10` | `#b27300` | `#8f5fe8` | `#7a7a7a` | `#c37c56` | `#7a8f3a` | `#b04a72` |

### Dark values

| Variable | alpine | passport | lagoon | orchid | graphite | terracotta | sage | rosewood |
|---|---|---|---|---|---|---|---|---|
| `--bg` | `#0a1522` | `#121a13` | `#061a1b` | `#130d22` | `#0c0c0d` | `#1c1310` | `#0f1611` | `#1a0f14` |
| `--surface` | `#12202f` | `#1b261d` | `#0d2a2c` | `#1c1432` | `#171718` | `#281c17` | `#18221a` | `#26171d` |
| `--surface-2` | `#0e1a28` | `#162018` | `#0a2224` | `#17102a` | `#121213` | `#231813` | `#131c15` | `#20131a` |
| `--ink` | `#ece8df` | `#ece8df` | `#ece8df` | `#ece8df` | `#ece8df` | `#ece8df` | `#ece8df` | `#ece8df` |
| `--ink-2` | `#c9c6bd` | `#c9c6bd` | `#c9c6bd` | `#c9c6bd` | `#c9c6bd` | `#c9c6bd` | `#c9c6bd` | `#c9c6bd` |
| `--muted` | `#a3a6b3` | `#a3a6b3` | `#a3a6b3` | `#a3a6b3` | `#a3a6b3` | `#a3a6b3` | `#a3a6b3` | `#a3a6b3` |
| `--line` | `#213449` | `#2b392d` | `#1a4144` | `#2d2150` | `#2a2a2c` | `#3b2b23` | `#2a3a2d` | `#3b2631` |
| `--line-strong` | `#5a7087` | `#647466` | `#497a7d` | `#6f6198` | `#666668` | `#7f685b` | `#5d7361` | `#806370` |
| `--dash` | `#4a6482` | `#5b705e` | `#3c7b80` | `#5f4d99` | `#5a5a5e` | `#7d6350` | `#62806a` | `#7d5a6a` |
| `--dash2` | `#2e4560` | `#394a3b` | `#245357` | `#3c2d66` | `#38383b` | `#4a362b` | `#364a39` | `#4a3340` |
| `--track` | `#1a2b3d` | `#243026` | `#14393c` | `#261a42` | `#232325` | `#33241d` | `#223025` | `#33202a` |
| `--brand-text` | `#8fc1f5` | `#a6dcb5` | `#6fe0e4` | `#c3a9fb` | `#f2f2f2` | `#f0b69a` | `#b5dcb5` | `#f0b4cb` |
| `--brand-fill` | `#1f4e82` | `#2a6a45` | `#00757c` | `#4a2d99` | `#3a3a3d` | `#8a3f22` | `#3f6b45` | `#7a2d4d` |
| `--brand-tint` | `#14263a` | `#1a2e20` | `#0f3235` | `#21163d` | `#1e1e20` | `#33211a` | `#1a2b1e` | `#321823` |
| `--brand-tint-2` | `#1c3550` | `#25422d` | `#174a4e` | `#30215a` | `#2a2a2d` | `#4a2f23` | `#253d29` | `#4a2636` |
| `--on-brand` | `#f4f9ff` | `#fffaf0` | `#effaf9` | `#f6f1ff` | `#ffffff` | `#fff8f2` | `#f4f8f2` | `#fff7f9` |
| `--action` | `#2873ce` | `#377350` | `#008188` | `#7d4fe0` | `#f2f2f2` | `#b85a37` | `#4c8153` | `#b8467a` |
| `--on-action` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` | `#111111` | `#ffffff` | `#ffffff` | `#ffffff` |
| `--depart-tint` | `#123027` | `#33290f` | `#33260a` | `#0f2f24` | `#3a3000` | `#2a2d15` | `#2d2616` | `#12302f` |
| `--depart-text` | `#7fd8b6` | `#efd07a` | `#ffd27a` | `#7fe0b8` | `#ffe27a` | `#c9d58a` | `#e3c58f` | `#8fd6d1` |
| `--support-tint` | `#123027` | `#33290f` | `#33260a` | `#0f2f24` | `#232325` | `#2a2d15` | `#2d2616` | `#12302f` |
| `--support-text` | `#7fd8b6` | `#efd07a` | `#ffd27a` | `#7fe0b8` | `#cfcfd3` | `#c9d58a` | `#e3c58f` | `#8fd6d1` |
| `--support-fill` | `#2f9b78` | `#a87b10` | `#b27300` | `#1f8a63` | `#6a6a70` | `#6f7f33` | `#9a7035` | `#2f7673` |
| `--accent` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` | `#c8462d` |
| `--accent-text` | `#f29a86` | `#f29a86` | `#f29a86` | `#f29a86` | `#f29a86` | `#f29a86` | `#f29a86` | `#f29a86` |
| `--accent-tint` | `#3a2420` | `#3a2420` | `#3a2420` | `#3a2420` | `#3a2420` | `#3a2420` | `#3a2420` | `#3a2420` |
| `--danger-bg` | `#2a1f1d` | `#2a1f1d` | `#2a1f1d` | `#2a1f1d` | `#2a1f1d` | `#2a1f1d` | `#2a1f1d` | `#2a1f1d` |
| `--danger-line` | `#6b3a30` | `#6b3a30` | `#6b3a30` | `#6b3a30` | `#6b3a30` | `#6b3a30` | `#6b3a30` | `#6b3a30` |
| `--bar-partial` | `#3f78b3` | `#4a8d63` | `#1f8f95` | `#6f4fc4` | `#6a6a70` | `#b8623d` | `#5b8f63` | `#b0577c` |
| `--overlay` | `#04080e` | `#060a07` | `#020b0c` | `#07040f` | `#000000` | `#0d0806` | `#060a07` | `#0b0508` |
| `--orb` | `#2b7de0` | `#a87b10` | `#c47f00` | `#8f5fe8` | `#8a8a8f` | `#b8835c` | `#7c9743` | `#d06d96` |

Palette character, in one line each: Alpine icy blue with navy and azure; Passport parchment with forest green and gold; Lagoon aqua with teal and amber; Orchid lavender with violet and mint; Graphite monochrome with a highlighter-yellow departure; Terracotta warm blush with clay orange and olive; Sage soft green with deep green and clay; Rosewood dusty pink with wine and teal.

## 4. Type, shape, spacing, motion

- Font: system stack (`system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`). A per-trip font option is later work, so keep font-family in one variable.
- Radii: cards 16px, hero 24px, inputs and buttons 10–14px, pills fully rounded.
- Touch targets: at least 44px tall for anything tappable (buttons, nav items, icon buttons, chips). Inputs are 44–48px.
- Focus: visible focus ring on every interactive element (use `:focus-visible`).
- Motion: short entrance and sheet transitions (about 0.25s). Loading skeletons shimmer. Wrap all animation in `@media (prefers-reduced-motion: reduce)` and turn it off.
- Icons: simple 2px-stroke line icons, `currentColor`.

## 5. Screens

Canvas sections, top to bottom. "M" is mobile at 390 wide, "D" is desktop at 1440 wide (fluid).

| Section | Frames | Notes |
|---|---|---|
| Overview | D Overview, M Overview, M Plan · Timeline | Hero card with countdown, location and traveler avatars. Desktop shows the timeline inside Overview. |
| Flights | D Flights, M Flights | Boarding-pass cards for "My flights". Desktop adds an All-flights table with filter. Arrival and departure are color-coded. |
| Lodging | D Lodging, M Stays (empty), M Stays (sample), M Add a stay | "Nights covered" bar; empty state offers Add a stay. |
| Todos | D Todos, M Todos | Progress ring. Hide-completed toggle. Table of everyone's todos on desktop. |
| Links | D Links, M Links (empty), M Links (sample), M Add a link | Links grouped by name, with a group chooser in the form. |
| Weather | D Weather, M Weather (waiting), M Weather (forecast) | Forecast opens within a window before the trip; before that, show "Forecast opens <date>". 12-day strip plus hourly charts. |
| Guests | D Guests, M Guests | Travelers with roles, invite codes, ownership transfer, leave trip. |
| Trips, account and shared pieces | D Edit trip modal, D Account popover, M More, M Edit trip, M Confirm delete, M Join a trip, M New trip, M Tab bar | Edit trip includes the Trip colors picker (owner only). |
| Dark mode | D Overview, M Appearance, M Overview, M Plan, M Todos | Dark is a theme, not separate screens. |
| Loading and error states | D Loading, D Weather error, M Loading, M Offline, M Weather error, M Form errors, M Trip not found, M Save failed | See section 6. |
| Palette options | all eight palettes, light row and dark row | Comparison board only. Not a screen. |

Interactive prototypes on the canvas (open them to see the intended behavior): Todos checkboxes, Edit trip delete confirmation, Join a trip, Appearance toggle, desktop Edit trip modal, desktop account popover, Trip colors picker (live preview).

## 6. States and behavior

- **Loading:** skeleton shapes in the final layout, `role="status"`, `aria-busy`, "Loading your trip…". No blocking spinners.
- **Offline:** banner at the top ("You're offline. Showing saved data."), saved data stays visible, writes are disabled, and a note says changes will not save. Depends on how Firestore caching is configured, so confirm.
- **Fetch error (weather):** inline alert with "Try again". Say that the trip data is fine.
- **Form errors:** summary at the top ("2 things to fix before saving"), red outline on the field, message under the field with an icon. Do not rely on color alone.
- **Trip not found / no access:** full-page message with Join with a code, Go to my trips, Sign out.
- **Save failed:** toast with Retry. Roll back the optimistic change.
- **Dialogs:** Join and New trip are sheets on mobile and dialogs on desktop. Join accepts a code; a wrong code shows an error without closing.
- **Edit trip (owner):** Name, Timezone, Start and End date, Location, optional Latitude and Longitude (they turn on the forecast), Trip colors, then the Danger zone. A guest who is not the owner does not see Trip colors or the Danger zone.

## 7. Real data vs sample data in the mockups

Real (from the live app): trip "2027-02 Japan Ski Trip", Feb 4–15 2027, Sapporo, Asia/Tokyo, owner Brendan Thompson, guests Filip Jander and Sean Bonaventure, six flights, two todos.

Sample (labelled on screen, never hard-code): the invite code `J4X9-RP2T`, lodging (Hotel Example Sapporo, Example Ski Chalet), `example.com` links, forecast numbers.

## 8. Suggested build order

1. Add the variables and the three attributes (`data-theme`, `data-palette`) and migrate `css/styles.css` to use only variables. Default Alpine, System theme.
2. App shell: sidebar and tab bar at the 900px breakpoint; More menu; account popover.
3. Screen by screen: Overview, Flights, Todos, Guests, Lodging, Links, Weather. For each: empty, loading and error states.
4. Edit trip: new modal and sheet, Danger zone, then move delete out of Admin and remove the Admin view.
5. Appearance toggle (personal), then the owner's palette picker with the `firestore.rules` change.
6. Check contrast, focus, 44px targets and reduced motion on a real device.

## 9. Open questions

- Does the current Firestore setup have offline persistence turned on? The offline state assumes it.
- Should guests (non-owners) be allowed to see which palette is set? The mockups assume they just see the result.
- Where should "Switch trip" live on desktop if a user has many trips? The mockup shows a single-trip switcher button in the sidebar.
- Per-trip fonts and free-form colors: not designed.
