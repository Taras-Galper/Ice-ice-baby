# Ice Ice Baby

A phone-first memory game. A finished ice cream appears for a few seconds; rebuild it from memory. The closer the match, the more points.

Play it: open `dist/index.html`. It is one file and needs no network.

## Rules

| Part of the match | Weight |
|---|---|
| Flavors (wrong extras count against you) | 45 |
| Toppings (left out of the sum when an order has none and you add none) | 30 |
| Pour height | 25 |

- Points are `1000 × match²`: 60% earns 360, 90% earns 810, and 100% earns 1,000 plus 500.
- Speed adds up to 100. Orders of 90% or more in a row multiply the points, up to ×3.
- An order below 50% is a miss. Three misses close the shop.
- Orders get harder: more flavors and toppings, less time to look and to pour.

All of this lives in `src/rules.js`.

## Work on it

```bash
npm install
npm run build      # writes dist/index.html
npm test           # rules
npm run test:play  # plays the built page in a browser (needs Playwright)
```

- `src/sundae.js`: the cone, the soft-serve rope and the toppings
- `src/materials.js`: ice cream, sauce, waffle and marble surfaces
- `src/scene.js`: the shop, lights and camera
- `src/main.js`: the game loop and controls

Add `#fps` to the address to see the frame rate. Everything is generated in code; there are no photos or models from elsewhere.
