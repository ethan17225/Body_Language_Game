import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "blg-team-avatars",
		compatibilityDate: "2026-12-07",
		workersDev: true,
		entrypoint,
		env: {
			AVATARS: bindings.r2({ name: "body-language-game-avatars" }),
		},
	},
});
