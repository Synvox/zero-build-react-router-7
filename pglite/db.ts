import { PGlite } from "@electric-sql/pglite";

export const db = new PGlite("idb://database");

// import { PGliteWorker } from "@electric-sql/pglite/worker";

// export const db = new PGliteWorker(
//   new Worker("/pglite/worker.js", {
//     type: "module",
//   })
// );
