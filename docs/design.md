# Design

The app looks like a guidebook and behaves like a training log: chalk, moss and clay colours, clear
rows, and numbers that read as data. No dark mode.

All values live at the top of [`app/src/app.css`](../app/src/app.css). Use the variables, not new colours.

## Colour

| Variable                | Used for                                                          |
| ----------------------- | ----------------------------------------------------------------- |
| `--bg`, `--card`        | Page and cards                                                    |
| `--panel`               | Areas that recede, such as the map before it loads                |
| `--ink`, `--ink-soft`   | Text and secondary text, dark enough for direct sun               |
| `--line`, `--hairline`  | Borders of controls, dividers between rows                        |
| `--moss`                | The main action and flashes                                       |
| `--clay`                | Redpoints and projects                                            |
| `--danger`              | Deleting and errors only                                          |
| `--tier-1` to `--tier-7`| Grades: 4a, 5b, 6a, 6b+, 7a, 7b+ and 8a are where each one starts |

The grade is always written inside its badge. Colour helps to scan, it never carries the meaning alone.
The same goes for the status icons, which have a text label for screen readers.

## Type

Spline Sans for everything people read, Spline Sans Mono for logged data: grades in charts, dates, counts,
coordinates, codes. Both are bundled, so they work offline. Nothing is smaller than 12 px.

## Layout

There is one breakpoint, 860 px.

- **Phone:** one column, tabs at the bottom, forms slide up from the bottom. Map and list are two views of
  the start page.
- **Wide:** navigation at the top, list on the left, map on the right. The map on an area page can be
  hidden to give the list all the room.

## Behaviour

- Anything that can be tapped is at least 40 px high, main actions 44 px or more.
- Nothing that can be tapped lies under the phone's own buttons or status bar. What touches an edge of the
  screen keeps clear of it with `--safe-top`, `--safe-right`, `--safe-bottom` and `--safe-left`.
- No page is wider than a 360 px phone, in any language and with large text. Long button labels wrap.
- Actions happen immediately and offer **Undo**. A question comes first only when something is lost for
  other people or for good.
- Being offline is normal, not an error. The app says how many changes are waiting and nothing else changes.
- A control a person may not use is not shown, instead of being greyed out.
- Every map function has a way without the map: list, place search, coordinates.
- Nothing plays by itself for people who asked their device for less motion, and every film can be stopped and
  dragged.
- Error messages say what happened and what to do.
- Texts are in [`app/src/lib/messages`](../app/src/lib/messages). German uses "ss" instead of "ß",
  "Route" and never "Tour", "Ascent" and never "Begehung", and "Kletterstatistik" for the statistics page.
