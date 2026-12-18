import { createFileRoute } from "@tanstack/react-router";
import { aiConfig, sttConfig, supabaseConfig } from "../../server/env";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: () =>
        Response.json({
          ok: true,
          supabaseConfigured: !!supabaseConfig(),
          aiConfigured: !!aiConfig(),
          sttConfigured: !!sttConfig(),
        }),
    },
  },
});
