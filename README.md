# Kanpur Ragdoll City

A 3D ragdoll sandbox set in a Kanpur-style city. Run through the bazaar, borrow an auto, spill a few thelas, and don't argue with the cows. It runs in the browser on desktop and phones.

Built with [three.js](https://threejs.org), [Rapier](https://rapier.rs) physics and [Vite](https://vite.dev).

## Run it

```bash
npm install
npm run dev
```

To open it on a phone on the same Wi-Fi, use `npm run dev -- --host`.

`npm run build` writes the finished site to `dist/`, and `npm run preview` serves that build locally.

## Controls

| Key | Action |
| --- | --- |
| W A S D, mouse | Move, look |
| Shift, Space | Run, jump |
| Left click | Punch, throw |
| Right click or F | Grab |
| E | Take or leave a vehicle |
| G | Sutli bomb |
| R | Go ragdoll |
| Q | Slow motion |
| H | Horn |
| M | City map |
| Esc | Pause |

Phones play sideways. On foot there is a joystick. In a vehicle there are buttons instead: forward and back on the left; steering, brake and drift on the right. The menu can move and resize those buttons and set how strongly the car steers.

Graphics on Auto adjusts to the device; Low, Medium and High are in the menu.

## Credits

Models, textures and skies are listed in [CREDITS.md](CREDITS.md).
