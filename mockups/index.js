// Mockup rounds, newest last. scripts/new-round.py appends entries here.
// Each round lives in mockups/<id>/round.js (see mockups/README.md).
export default [
  { id: "omatinta-baseline", title: "Omatinta · current Generate view", load: () => import("./omatinta-baseline/round.js") },
];
