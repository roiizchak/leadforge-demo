import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Netlify build artifacts (compiled bundles) — not source.
    ".netlify/**",
  ]),
  // Bundling fence: pipeline + Netlify background-function code must never
  // transitively import next/headers or any request-only module (cookie-based
  // Supabase server client, config.ts, auth.ts). Doing so breaks the standalone
  // function bundle and hangs jobs in `pending`. See CLAUDE.md bundling rule.
  {
    files: [
      "src/lib/pipeline.ts",
      "src/lib/keys.ts",
      "src/lib/env.ts",
      "src/lib/validation.ts",
      "src/lib/supabase/admin.ts",
      "src/lib/crypto.ts",
      "src/lib/apify.ts",
      "src/lib/enrich.ts",
      "src/lib/personalize.ts",
      "src/lib/webEmail.ts",
      "src/lib/dedup.ts",
      "src/lib/demoLeads.ts",
      "src/lib/csv.ts",
      "netlify/functions/**",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "next/headers", message: "Request-only API; not allowed in pipeline/background code." },
          ],
          patterns: [
            {
              group: ["**/supabase/server", "**/config", "**/auth"],
              message:
                "Request-only module (imports next/headers). Not allowed in pipeline/background code.",
            },
          ],
        },
      ],
    },
  },
]);

export default eslintConfig;
