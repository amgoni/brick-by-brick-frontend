import type { Person } from "@/lib/api/types";
import type { Router } from "../router";

export function registerPeopleRoutes(router: Router) {
  // Everyone, by name: what pickers need. The Staff module adds the rest.
  router.get("/people", ({ db }): Person[] =>
    [...db.people]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ id, name, role }) => ({ id, name, role })),
  );
}
