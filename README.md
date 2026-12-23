# Ice Ice Baby

A phone-first memory game. A finished ice cream appears for a few seconds; rebuild it from memory. The closer the match, the more points.

Play it: open `dist/index.html`. It is one file and needs no network.

## Rules

| Part of the match | Weight |
|---|---|
| Cone or cup | 15 |
| Flavors (wrong extras count against you) | 40 |
| Toppings (left out of the sum when an order has none and you add none) | 25 |
| Pour height | 20 |

- Points are `1000 × match²`: 60% earns 360, 90% earns 810, and 100% earns 1,000 plus 500.
- Speed adds up to 100. Orders of 90% or more in a row multiply the points, up to ×3.
- Miss the mark three times and the shop closes. Customers want 40% at first, then 50% (order 4), 60% (7), 70% (11), 80% (15) and 90% (19 on).
- Time follows the order: more details or a taller pour gets longer, but the pace quickens until order 16. Every fifth order is a breather. Lookalike flavors (vanilla and banana, strawberry and cherry, pistachio and mint chip, chocolate and coffee) join at the fourth order.

The menu: 4 cones and cups, 8 flavors, 5 dry toppings, 3 sauces.

All of this lives in `src/rules.js`.

After each order the match counts up and the ice cream reacts: a sprinkle shower for 100%, a hop and a few sprinkles from 90%, a nod for a pass, and on a miss it slips off its cone and flops onto the counter. A tap skips to the ticket. With reduced motion switched on, only the light and sound change.

## Work on it

```bash
npm install
npm run build      # writes dist/index.html
npm test           # rules
node test/difficulty.mjs  # simulates how long different players last
npm run test:play  # plays the built page in a browser (needs Playwright)
```

- `src/sundae.js`: the cones and cup, the soft-serve rope and the toppings
- `src/materials.js`: ice cream, sauce, waffle and marble surfaces
- `src/station.js`: the flavor and topping stations, seen from above
- `src/shower.js`: the falling sprinkles
- `src/scene.js`: the shop, lights and camera
- `src/main.js`: the game loop and controls

Add `#fps` to the address to see the frame rate. Everything is generated in code; there are no photos or models from elsewhere.

## Online

`npm run build` also writes `web/index.html`, the copy for https://taftaras.com/ice-ice-baby/ with link preview tags. Upload it with `web/preview.jpg` and `web/.htaccess`.

## Film

`film/film.mjs` films a square clip (`CUT=short` for 12 seconds, `CUT=long` for 16) of the real game, frame by frame, with the game's own sounds. The orders are chosen, the taps are scripted and most steps run faster than real play (see `warp`).
