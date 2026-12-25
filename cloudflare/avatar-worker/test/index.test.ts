import { exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";

it("responds on /health", async () => {
	const response = await exports.default.fetch("https://example.com/health");
	expect(response.status).toBe(200);
	expect(await response.json()).toEqual({ ok: true });
});

it("rejects non-image uploads", async () => {
	const response = await exports.default.fetch("https://example.com/upload", {
		method: "POST",
		headers: { "Content-Type": "text/plain" },
		body: "hello",
	});
	expect(response.status).toBe(415);
});
