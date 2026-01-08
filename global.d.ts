import { PGliteWorker } from "@electric-sql/pglite/worker";

declare global {
  interface Window {
    pglite: PGliteWorker;
  }
}
