// Where the speech server has whole utterances written down: here, by what writes dictations down, so one Cohere
// Transcribe is in memory for both. It listens on this machine only and answers whoever has its token.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { BACKGROUND_CONTEXT, reportError } from "@earendil-works/pi-roam/v1";

/** A little over the 30 seconds an utterance has at most, as 16-bit samples 16,000 times a second. */
const SOUND_MAX = 40 * 32_000;

export type Writer = { readonly url: string; readonly token: string; readonly close: () => Promise<void> };

export async function startWriter(write: (samples: Int16Array) => Promise<string>): Promise<Writer> {
	const token = randomBytes(32).toString("hex");
	const wanted = Buffer.from(`Bearer ${token}`);
	const server = createServer(async (request, reply) => {
		const given = Buffer.from(request.headers.authorization ?? "");
		if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return void reply.writeHead(401).end();
		try {
			const chunks: Buffer[] = [];
			let size = 0;
			for await (const chunk of request) {
				size += (chunk as Buffer).length;
				if (size > SOUND_MAX) return void reply.writeHead(413).end();
				chunks.push(chunk as Buffer);
			}
			const sound = new Uint8Array(Buffer.concat(chunks));
			const text = await write(new Int16Array(sound.buffer, 0, sound.length >> 1));
			reply.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end(text);
		} catch (error) {
			// The speech server writes it down itself then.
			reportError("dictation: voice mode's words", error, BACKGROUND_CONTEXT);
			reply.writeHead(503).end(error instanceof Error ? error.message : "");
		}
	});
	await new Promise<void>((done, fail) => {
		server.once("error", fail);
		server.listen(0, "127.0.0.1", done);
	});
	return {
		url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
		token,
		close: () =>
			new Promise((done) => {
				server.close(() => done());
				server.closeAllConnections();
			}),
	};
}
