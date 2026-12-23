# Brawl Stars Ranked Draft Picker

A free, static ranked-draft helper. It uses local JSON files for brawler roles,
map pools, meta weights, and matchup data, and caches the app for repeat offline
use.

## Run locally

Serve this directory with any static web server (for example,
`python3 -m http.server 8000`) and open `http://localhost:8000`. The app uses
`fetch()` for its local data, so it should be served over HTTP rather than opened
directly as a `file://` URL. It can also be deployed as-is to GitHub Pages or
another static host.

Choose a mode and map, then select six alternating bans (Team A starts). Map
threat recommendations are available during bans; after bans, pick suggestions
follow the snake order A, B, B, A, A, B. Pick recommendations rank available
brawlers by the selected map's meta weight, role diversity, positive matchup
scores, and matchup weaknesses. Use Undo to correct the last ban or pick, or
Reset to start a new draft. Adjust `data/brawlers.json` and `data/maps.json` to
tune the roster and local draft data.

Brawler health and damage are reference values in the local dataset; update
them as game balance changes.
