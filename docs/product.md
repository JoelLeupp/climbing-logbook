# Product

## What it is for

A trip journal for a small group of climbing friends, about 1 to 10 people. It is organised the way a
trip is: area, sector, climb, ascent. It is used in two situations that matter equally:

- **At the crag, on a phone.** Often without signal, in the sun, with chalky hands. Logging an ascent
  has to take one or two taps.
- **At home, on a bigger screen.** Planning the next trip, adding sectors and climbs, looking at photos.

## Words

The same words are used in the app, the code and the docs.

| Word        | Meaning                                                                          |
| ----------- | -------------------------------------------------------------------------------- |
| Area        | A climbing area. Contains sectors.                                               |
| Sector      | A part of an area. Contains climbs.                                              |
| Climb       | One route or one boulder.                                                        |
| Grade       | French / Fontainebleau scale from 4a to 9c+, the same for routes and boulders.   |
| Log         | One person's entry for one climb: flash, redpoint, project or todo.              |
| Flash       | Climbed on the very first attempt.                                               |
| Redpoint    | Climbed after earlier attempts.                                                  |
| Project     | Attempts without success so far.                                                 |
| Todo        | Seen, wanted, not tried.                                                         |
| Achievement | Something a person has reached, such as a first 7a. Worked out from their log.    |
| Outing      | What one person did in one area on one day. One card in the feed.                |
| Fist bump   | Applause for somebody else's log entry. `cheer` in the code.                     |
| Trace       | Where one person was during a day, recorded with GPS. Only they see it.          |
| Group       | The people who share a logbook. Everyone belongs to exactly one.                 |
| Invite code | Lets a new person join a group. Any member can renew it, which ends the old one. |

## What it does

- **Areas, sectors, climbs.** Create, edit and delete them. An area gets its position from GPS, a tap on
  the map, a place search or typed coordinates. Sectors and climbs may have their own position and
  otherwise appear at their parent's.
- **Logging.** Flash is one tap. Redpoint and attempts ask for the number of attempts. Every entry can be
  undone right away and edited later. Flash is only offered before the first attempt, and logging an
  attempt or ascent takes the climb off the todo list.
- **Photos and videos** on areas, sectors, climbs and log entries. A phone takes them with its camera, every
  device can add existing ones. Videos are made smaller first, to about 20 MB a minute.
- **Comments** on climbs.
- **Search** by name or grade across the whole logbook, ignoring accents.
- **Logbook page.** Sends by grade, hardest flash and redpoint, open projects, todo list, diary.
- **Achievements.** Grades climbed, flashed and solid (5 different climbs), separately for routes and
  boulders, and special ones such as a project sent after 10 attempts. Old entries count. Reaching a grade
  includes all easier ones. There are no streaks and no ranking by grade: they would punish rest days and
  reward only the strongest.
- **Feed.** What everyone in the group climbed, by day and area, with photos, achievements and fist bumps.
  Only shown with an account.
- **Year in review.** Numbers, hardest sends, favourite area and up to three photos as a picture to share.
- **Trace.** Switched on and off by hand. Shows the way of the day on the map, with each climb where it
  was logged, numbered in the order of the day, and plays it back. No distances, durations or times of day: it
  is about the climbs, not a hike. On Android it goes on with the screen off.
- **Animated year.** Plays the year on the map in order: where, when, what was climbed, photos and traces.
  It can be shared as a video of less than a minute, without the traces.
- **Nearby area.** If GPS was allowed before, the start page points to an area within 2 km.
- **Groups** with invite codes. Several groups can share a server without seeing each other.
- **Backup** to a zip file with all entries, photos and videos, and back.

## Who may change what

Areas, sectors, climbs and their photos belong to the group: every member may edit and delete them. Log
entries, their photos, comments and fist bumps belong to the person who wrote them. The server keeps every version of
these records, so an unwanted change can be traced. Traces are different: only their owner sees them, and
deleting one removes its positions everywhere.

## What it does not do

- No public database, no community features, no search engine pages.
- No membership in several groups at once.
- No push notifications.
- No iOS app. The browser version works on an iPhone and can be added to its home screen.
- No downloading of whole map regions. The free map servers forbid it, so only tiles that were looked at
  are kept.
