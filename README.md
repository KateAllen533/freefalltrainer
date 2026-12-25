# Freefall altimeter trainer

A skydiving ground-practice simulator that runs in a browser, from takeoff to landing. Built for AFF students working on altitude awareness.

**Open it:** https://kateallen533.github.io/freefalltrainer/

On a phone, open the link and choose **Add to Home screen**. After the first full load it also works with no signal.

> Ground practice only. It does not replace recurrency training, an instructor or your drop zone's procedures. Use the altitudes your instructor gives you.

## What it does

- **Ride up** from the runway, or start in the door at exit altitude.
- **Freefall** in real time with a wrist altimeter, analog or digital. It calls lock on at 6,000 ft and pull at 5,500 ft, on screen and aloud.
- **Canopy** flight to landing: control check, decision altitude, holding area, then downwind, base and final at 900, 600 and 300 ft, and a flare. It flies itself until you press a toggle.
- **Wind** from calm to 20 mph, or your own winds aloft at five levels. Wind moves the exit spot and the pattern.
- **Scored drills**: check the altimeter yourself, or catch one that sticks.

The ground is Skydive Spaceland Houston (TE88) in Rosharon, Texas. The landing target is a point picked in the mown grass, not an assigned landing area. This project is not connected with Skydive Spaceland.

## Numbers it uses

| Value | Default | Source |
| --- | --- | --- |
| Lock on, wave off and pull | 6,000 ft, 5,500 ft | [USPA Category C](https://uspa.org/skydiveschool/C) |
| Student decision altitude | 2,500 ft | [USPA Category A](https://uspa.org/skydiveschool/A) |
| Pattern | 900, 600, 300 ft | [USPA Category A](https://uspa.org/skydiveschool/A) |
| Solo student surface wind limit | 14 mph | [USPA SIM 2-1](https://uspa.org/SIM/2-1) |
| Fall speed | 120 mph | Setting |
| Canopy | 25 mph forward, 15 ft/s down | Round figures for a large student canopy |

## Work on it

Needs Node 22 or newer.

```sh
npm ci
npm start              # builds, then serves http://127.0.0.1:8080/freefalltrainer/
npm test               # flight and altitude checks
npx playwright install chromium   # once
npm run build && npm run test:browser
npm run format
```

| Path | What is there |
| --- | --- |
| `src/js/physics.js`, `wind.js`, `canopy.js`, `flight.js` | Falling, wind, canopy and aircraft. No screen code, so the tests run them directly |
| `src/js/sim.js` | Runs a jump from start to debrief |
| `src/js/world.js`, `plane.js` | The realistic 3D view |
| `src/js/simple.js` | The simple drawn view for older devices |
| `src/public/ground` | Aerial photos and tree positions, made by `scripts/imagery.py` |

## How it is published

- **Test** runs on every pull request.
- **Deploy** runs on every push to `main`. It tests first, publishes to GitHub Pages only if everything passes, then opens the live site to check it.
- **Link check** opens the live site every Monday and files an issue if it is down. GitHub pauses scheduled jobs in a public repo after 60 days with no activity. The site stays up; turn the job back on from the Actions tab.
- **Release** runs when you push a tag such as `v1.0.0`. It attaches `freefall-trainer.html`, one file with everything inside that opens in a browser with no hosting. Keep a copy as a backup.

To use your own domain, set it under **Settings, Pages, Custom domain** and point a `CNAME` record at `kateallen533.github.io`. The app needs no changes.

## Credits

- Ground photos: USGS and USDA, [The National Map](https://www.usgs.gov/programs/national-geospatial-program/national-map) (NAIP Plus). Public domain.
- 3D: [three.js](https://threejs.org), MIT.
- Type: [Barlow](https://github.com/jpt/barlow), SIL Open Font License.

[MIT license](LICENSE), copyright Global Technology Consulting LLC.
