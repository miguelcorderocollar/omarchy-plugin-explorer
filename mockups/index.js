// Mockup rounds, newest last. scripts/new-round.py appends entries here.
// Each round lives in mockups/<id>/round.js (see mockups/README.md).
export default [
  { id: "omatinta-baseline", title: "Omatinta · current Generate view", load: () => import("./omatinta-baseline/round.js") },
  { id: "omatinta-r1", title: "Omatinta · round 1 layouts", load: () => import("./omatinta-r1/round.js") },
  { id: "omatinta-r2", title: "Omatinta · round 2 studio polish", load: () => import("./omatinta-r2/round.js") },
  { id: "omatinta-r3", title: "Omatinta · round 3 states", load: () => import("./omatinta-r3/round.js") },
];
