import type { RouteObject } from "react-router";

export default [
  {
    path: "/",
    lazy: () => import("./routes/test"),
    hydrateFallbackElement: <div>Loading...</div>,
    middleware: [
      async () => {
        await import("./db/init");
      },
    ],
  },
] as RouteObject[];
