# Design

Direction for the Tracker web app and desktop window, taken from the existing styles.

Dial: ENERGY 1 / RHYTHM 1 / MOTION 1. These are working tools: numbers first, no decoration.

## Palette

Values live in `web_ui/tracker-client/src/styles.css` and `desktop/src/styles.css`, with a
light and a dark set that follow the system theme.

| Role (web) | Light | Dark |
|------------|-------|------|
| Background | `#f5f5f2` | `#161615` |
| Surface | `#ffffff` | `#1f1f1d` |
| Text | `#22221f` | `#ecebe6` |
| Secondary text | `#6b6a64` | `#a9a8a0` |
| Accent | `#0f6e56` | `#5dcaa5` |
| Danger | `#b3261e` | `#f2817a` |

The green accent comes from the app icon and marks the selected item and the main action.
Category colors are data, not decoration.

## Type

The system font, so the window looks native on Windows and macOS. Monospace is only for
times and durations, where digits have to line up.

## Layout

- Web: one left-aligned column up to 1040px. The header wraps when it runs out of room.
- Web: actions on one task sit at the right end of its row. They appear on hover and keyboard
  focus, and are always visible on touch screens. Editing opens in a dialog, like deleting a
  category. Errors block saving; warnings (overlapping tasks) are shown on amber and do not.
- Desktop: a window as small as 170px, 24px controls, one setting per row.

## Language

- Russian and English. Both apps keep their texts in `src/lib/i18n.ts`; English must have
  every key Russian has, or the build fails.
- Web: an EN/RU switch in the header and on the sign-in form, always visible, so someone who
  cannot read the current language can still find it.
- Desktop: a list in the settings, like the other choices there. Languages are named in
  their own language.
- Switching applies at once and keeps filters and typed text. Names of tasks and categories
  and error details from the server are not translated.
