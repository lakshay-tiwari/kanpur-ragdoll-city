# Kanpur Ragdoll City

A 3D ragdoll sandbox with a story, set in a Kanpur-style city. Run through the bazaar, borrow an auto, spill a few thelas, and don't argue with the cows. It runs in the browser on desktop and phones.

Built with [three.js](https://threejs.org), [Rapier](https://rapier.rs) physics and [Vite](https://vite.dev).

## Run it

```bash
npm install
npm run dev
```

To open it on a phone on the same Wi-Fi, use `npm run dev -- --host`.

`npm run build` writes the finished site to `dist/`, and `npm run preview` serves that build locally.

## Hosting

The finished game is a folder of plain files, so any host can serve `dist/`: Vercel, AWS S3 with CloudFront, or another web server.

On Vercel, the live site counts visitors with Vercel Web Analytics. It has to be switched on once in the project's Analytics tab. `src/analytics.js` is the only file that knows about it. Builds made anywhere else leave it out by themselves, so moving to another host needs no change in the code.

## Three cities

The city map has a button each for Kanpur, Lucknow and Bahjoi. Drive the highways between them, or pick a place on the map and press "Go to". On the home page you choose where to start, and the choice is kept for the next visit. When you start in Kanpur, the other two load in the background after the game has started. The story plays in Kanpur.

In Lucknow you will find Rumi Darwaza, the Bara and Chota Imambara, Husainabad Clock Tower, Hazratganj, Vidhan Sabha, Charbagh, Ambedkar Park, the 1090 crossing, Marine Drive, Lulu Mall, Ekana Stadium and Janeshwar Mishra Park.

In Bahjoi you will find the railway station, the Intermediate College, the Community Health Centre, S.S. Hospital, the Kotwali, Divyalok Restaurant, Mayur Bar, DR Resort, Trends, the One Stop Grocery Store, Bhagwantpur Devi Temple, Madina Masjid, Jama Masjid, the church, Maurya Park and, further out on NH 509, the I Generation Mega Mall.

In Kanpur and Lucknow, main roads, railway, metro and rivers follow the real map at a quarter of the distance. Bahjoi is a small town and has its full size; only the roads leading out of it are shortened. The highways between the cities are shortened further. Side streets, houses, the dhaba and the gate at the edge of Lucknow are made up, and some landmarks are moved or resized a little to fit.

## Story

**Kanpur ka Boss** has eight missions and an ending. You arrive at Kanpur Central with one bag and no money. From there you deliver laddus, steal back an SUV, race on The Mall Road, drift at Green Park, shake off the police, break up a gang's stalls in a five-minute bawaal and chase Dabbu Don to the Ganga Barrage.

Every mission earns one to three stars, and the stars decide your rank at the end. Progress is saved in the browser, and finished missions can be played again. Free play is open from the start.

All people in the story are made up.

## Police

In free play the police react to what you do. Hitting people, stealing vehicles, breaking things and throwing bombs add up to one to five stars.

| Stars | What follows |
| --- | --- |
| 1 | One car, and any constable who sees you |
| 2 | A second car that tries to get ahead of you |
| 3 | Faster cars; one overtakes and brakes in front of you |
| 4 | Officers close a street ahead of you |
| 5 | Everything they have, and two closed streets |

To lose them, get out of their sight and stay hidden. The bar under the stars shows how long, and the red circle on the round map shows where they are looking. Each time it runs out you lose one star; a new crime starts it again. If they catch you, you pay a fine in points and walk out into an open street nearby.

Low, Medium and High graphics allow three, four and five police cars at a time. In the story, only missions 6 and 7 have police.

## Controls

| Key | Action |
| --- | --- |
| W A S D, mouse | Move, look |
| Shift, Space | Run, jump; in a vehicle turbo, drift |
| Left click | Punch, throw |
| Right click or F | Grab |
| E | Take or leave a vehicle |
| G | Sutli bomb |
| Q | Slow motion |
| H | Horn |
| M | City map |
| Esc | Pause |

Phones play sideways. On foot there is a joystick. In a vehicle there are buttons instead: forward and back on the left; steering, brake and drift on the right. The menu can move and resize those buttons and set how strongly the car steers.

Graphics on Auto adjusts to the device; Low, Medium and High are in the menu.

## Credits

Models, textures and skies are listed in [CREDITS.md](CREDITS.md).
