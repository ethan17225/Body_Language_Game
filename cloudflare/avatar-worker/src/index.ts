const MAX_UPLOAD_BYTES = 262_144; // 256 KB
const AVATAR_FILE_RE = /^[a-zA-Z0-9_-]+\.(webp|jpg|png)$/;

const ALLOWED_TYPES: Record<string, string> = {
	"image/webp": "webp",
	"image/jpeg": "jpg",
	"image/png": "png",
};

const CORS_HEADERS: Record<string, string> = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type",
};

interface AvatarEnv {
	AVATARS: {
		put(
			key: string,
			value: ArrayBuffer,
			options?: {
				httpMetadata?: {
					contentType?: string;
					cacheControl?: string;
				};
			},
		): Promise<unknown>;
		get(key: string): Promise<{
			body: ReadableStream | null;
			httpEtag: string;
			httpMetadata?: {
				contentType?: string;
			};
		} | null>;
	};
}

function jsonResponse(body: unknown, status: number): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			...CORS_HEADERS,
			"Content-Type": "application/json; charset=utf-8",
			"X-Content-Type-Options": "nosniff",
		},
	});
}

function matchesMagicBytes(bytes: Uint8Array, contentType: string): boolean {
	if (contentType === "image/png") {
		return (
			bytes.length >= 4 &&
			bytes[0] === 0x89 &&
			bytes[1] === 0x50 &&
			bytes[2] === 0x4e &&
			bytes[3] === 0x47
		);
	}
	if (contentType === "image/jpeg") {
		return (
			bytes.length >= 3 &&
			bytes[0] === 0xff &&
			bytes[1] === 0xd8 &&
			bytes[2] === 0xff
		);
	}
	if (contentType === "image/webp") {
		return (
			bytes.length >= 12 &&
			bytes[0] === 0x52 && // R
			bytes[1] === 0x49 && // I
			bytes[2] === 0x46 && // F
			bytes[3] === 0x46 && // F
			bytes[8] === 0x57 && // W
			bytes[9] === 0x45 && // E
			bytes[10] === 0x42 && // B
			bytes[11] === 0x50 // P
		);
	}
	return false;
}

export default {
	async fetch(request: Request, env: AvatarEnv): Promise<Response> {
		const url = new URL(request.url);

		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: CORS_HEADERS });
		}

		if (request.method === "GET" && url.pathname === "/health") {
			return jsonResponse({ ok: true }, 200);
		}

		if (request.method === "POST" && url.pathname === "/upload") {
			const rawType = (request.headers.get("Content-Type") ?? "")
				.split(";")[0]
				?.trim()
				.toLowerCase();
			const ext = rawType ? ALLOWED_TYPES[rawType] : undefined;
			if (!rawType || !ext) {
				return jsonResponse(
					{ error: "Unsupported image format. Use WebP, JPEG, or PNG." },
					415,
				);
			}

			const contentLength = Number(request.headers.get("Content-Length") ?? "0");
			if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES) {
				return jsonResponse(
					{ error: "Image is too large. Max size is 256 KB." },
					413,
				);
			}

			const buffer = await request.arrayBuffer();
			if (buffer.byteLength === 0) {
				return jsonResponse({ error: "Empty image upload." }, 400);
			}
			if (buffer.byteLength > MAX_UPLOAD_BYTES) {
				return jsonResponse(
					{ error: "Image is too large. Max size is 256 KB." },
					413,
				);
			}

			const bytes = new Uint8Array(buffer);
			if (!matchesMagicBytes(bytes, rawType)) {
				return jsonResponse(
					{ error: "Uploaded bytes do not match declared image type." },
					415,
				);
			}

			const key = `avatars/${crypto.randomUUID()}.${ext}`;
			await env.AVATARS.put(key, buffer, {
				httpMetadata: {
					contentType: rawType,
					cacheControl: "public, max-age=31536000, immutable",
				},
			});

			return jsonResponse(
				{
					url: `${url.origin}/${key}`,
					key,
					size: buffer.byteLength,
					contentType: rawType,
				},
				201,
			);
		}

		if (request.method === "GET" && url.pathname.startsWith("/avatars/")) {
			const filename = url.pathname.slice("/avatars/".length);
			if (!AVATAR_FILE_RE.test(filename)) {
				return jsonResponse({ error: "Invalid avatar filename." }, 400);
			}

			const obj = await env.AVATARS.get(`avatars/${filename}`);
			if (!obj || !obj.body) {
				return jsonResponse({ error: "Avatar not found." }, 404);
			}

			const contentType =
				obj.httpMetadata?.contentType ??
				(filename.endsWith(".png")
					? "image/png"
					: filename.endsWith(".jpg")
						? "image/jpeg"
						: "image/webp");

			return new Response(obj.body, {
				status: 200,
				headers: {
					...CORS_HEADERS,
					"Content-Type": contentType,
					"Cache-Control": "public, max-age=31536000, immutable",
					ETag: obj.httpEtag,
					"X-Content-Type-Options": "nosniff",
				},
			});
		}

		return jsonResponse({ error: "Not found." }, 404);
	},
};
