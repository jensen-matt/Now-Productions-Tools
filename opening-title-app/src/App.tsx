import React, { useCallback, useEffect, useRef, useState } from "react";
import { buildMov, FPS_OPTIONS, FPS_TIMING, type Fps } from "./mov";
import { ANIM, drawFrame, H, MAX_LINES, W, type TitleState } from "./renderer";

const BUILTIN_BG = `${import.meta.env.BASE_URL}opening-title-bg.jpg`;
const FONT_FAMILY = '"ServiceNow Sans"';

// Everything is drawn in 4K space; 1080p just scales the context down.
const RESOLUTIONS = {
	"4K": { width: W, height: H, label: "4K (3840×2160)" },
	"1080p": { width: 1920, height: 1080, label: "1080p (1920×1080)" },
} as const;
type Resolution = keyof typeof RESOLUTIONS;
const DEFAULT_TEXT = "Streamline\nyour marketing\ncampaign";

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;

function loadImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error(`Could not load ${src}`));
		img.src = src;
	});
}

function fileSlug(lines: string[]) {
	const s = lines
		.join(" ")
		.replace(/[^\w\s-]/g, "")
		.trim()
		.split(/\s+/)
		.slice(0, 5)
		.join("_");
	return s || "Title";
}

type FontStatus = { kind: "loading" | "ok" | "bad"; message: string };
type RenderPhase = { kind: "idle" } | { kind: "rendering"; done: number; total: number } | { kind: "writing" } | { kind: "done"; message: string } | { kind: "error"; message: string };

export const App: React.FC = () => {
	const [text, setText] = useState(DEFAULT_TEXT);
	const [greenTop, setGreenTop] = useState(true);
	const [showLogo, setShowLogo] = useState(true);
	const [showBg, setShowBg] = useState(true);
	const [fps, setFps] = useState<Fps>("29.97");
	const [resolution, setResolution] = useState<Resolution>("1080p");
	const [bgImg, setBgImg] = useState<HTMLImageElement | null>(null);
	const [customBgName, setCustomBgName] = useState<string | null>(null);
	const [fontStatus, setFontStatus] = useState<FontStatus>({ kind: "loading", message: "Loading ServiceNow Sans…" });
	const [playing, setPlaying] = useState(true);
	const [phase, setPhase] = useState<RenderPhase>({ kind: "idle" });

	const rawLines = text.split("\n").map((s) => s.trim()).filter(Boolean);
	const lines = rawLines.slice(0, MAX_LINES);

	const titleState: TitleState = { lines, greenTop, showLogo, showBg, family: FONT_FAMILY, bgImg };
	const stateRef = useRef(titleState);
	stateRef.current = titleState;

	const canvasRef = useRef<HTMLCanvasElement>(null);
	const scrubRef = useRef<HTMLInputElement>(null);
	const timeRef = useRef<HTMLSpanElement>(null);
	const bgInputRef = useRef<HTMLInputElement>(null);
	const playStartRef = useRef(performance.now());
	const pausedAtRef = useRef(0);
	const playingRef = useRef(playing);
	playingRef.current = playing;

	const currentTime = () =>
		playingRef.current
			? Math.min((performance.now() - playStartRef.current) / 1000, ANIM.duration)
			: pausedAtRef.current;

	const renderPreview = useCallback((t: number) => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d")!;
		ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
		drawFrame(ctx, t, stateRef.current);
		if (scrubRef.current) scrubRef.current.value = String(Math.round(t * 1000));
		if (timeRef.current) timeRef.current.textContent = `${fmt(t)} / 0:06.50`;
	}, []);

	// Animation loop — only draws while playing, and stops on the last frame
	// rather than looping.
	useEffect(() => {
		let raf = 0;
		const loop = () => {
			if (playingRef.current) {
				const t = currentTime();
				renderPreview(t);
				if (t >= ANIM.duration) {
					pausedAtRef.current = ANIM.duration;
					playingRef.current = false;
					setPlaying(false);
				}
			}
			raf = requestAnimationFrame(loop);
		};
		raf = requestAnimationFrame(loop);
		return () => cancelAnimationFrame(raf);
	}, [renderPreview]);

	// While paused, redraw whenever an input changes.
	useEffect(() => {
		if (!playing) renderPreview(pausedAtRef.current);
	});

	// Built-in background.
	useEffect(() => {
		loadImage(BUILTIN_BG).then(setBgImg).catch(() => setBgImg(null));
	}, []);

	// Brand font: this computer's installed copy, else the server's (see styles.css).
	useEffect(() => {
		document.fonts
			.load('700 100px "ServiceNow Sans"')
			.then((faces) => {
				if (!faces.length) throw new Error("not loaded");
				setFontStatus({ kind: "ok", message: "ServiceNow Sans Bold loaded." });
			})
			.catch(() =>
				setFontStatus({
					kind: "bad",
					message: "ServiceNow Sans Bold isn't installed on this computer or the server, so a fallback font is showing.",
				}),
			);
	}, []);

	const pause = () => {
		pausedAtRef.current = currentTime();
		setPlaying(false);
	};
	const play = () => {
		// Pressing Play at the end starts over from the beginning.
		if (pausedAtRef.current >= ANIM.duration) pausedAtRef.current = 0;
		playStartRef.current = performance.now() - pausedAtRef.current * 1000;
		setPlaying(true);
	};

	const handleBgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const f = e.target.files?.[0];
		if (!f) return;
		setBgImg(await loadImage(URL.createObjectURL(f)));
		setCustomBgName(f.name);
	};

	const resetBg = async () => {
		setBgImg(await loadImage(BUILTIN_BG));
		setCustomBgName(null);
		if (bgInputRef.current) bgInputRef.current.value = "";
	};

	const renderAndSave = async () => {
		const state = stateRef.current;
		if (!state.lines.length) {
			setPhase({ kind: "error", message: "Type at least one line of title text first." });
			return;
		}
		const [timescale, delta] = FPS_TIMING[fps];
		const frames = Math.round((ANIM.duration * timescale) / delta);
		const out = RESOLUTIONS[resolution];
		const now = new Date();
		const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
		const fileName = `OpeningTitle_${fileSlug(state.lines)}_${resolution.toLowerCase()}_${fps}_${date}.mov`;

		// Ask where to save first, while still inside the click gesture.
		type Picker = (opts: unknown) => Promise<FileSystemFileHandle>;
		const picker = (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;
		let handle: FileSystemFileHandle | null = null;
		if (typeof picker === "function") {
			try {
				handle = await picker({
					suggestedName: fileName,
					types: [{ description: "QuickTime movie", accept: { "video/quicktime": [".mov"] } }],
				});
			} catch (err) {
				if (err instanceof DOMException && err.name === "AbortError") return;
				handle = null;
			}
		}

		const wasPlaying = playingRef.current;
		if (wasPlaying) pause();
		setPhase({ kind: "rendering", done: 0, total: frames });

		try {
			const cv = document.createElement("canvas");
			cv.width = out.width;
			cv.height = out.height;
			const ctx = cv.getContext("2d")!;
			ctx.setTransform(out.width / W, 0, 0, out.height / H, 0, 0);
			const blobs: Blob[] = new Array(frames);
			const inflight = new Set<Promise<void>>();
			let done = 0;
			for (let i = 0; i < frames; i++) {
				drawFrame(ctx, (i * delta) / timescale, state);
				const p = new Promise<Blob>((res, rej) =>
					cv.toBlob((b) => (b ? res(b) : rej(new Error("PNG encode failed"))), "image/png"),
				).then((b) => {
					blobs[i] = b;
					done++;
					setPhase({ kind: "rendering", done, total: frames });
				});
				inflight.add(p);
				p.finally(() => inflight.delete(p));
				if (inflight.size >= 4) await Promise.race(inflight);
			}
			await Promise.all(inflight);

			setPhase({ kind: "writing" });
			const { ftyp, mdatHeader, moov } = buildMov(blobs.map((b) => b.size), out.width, out.height, timescale, delta);
			const mov = new Blob([ftyp, mdatHeader, ...blobs, moov], { type: "video/quicktime" });

			if (handle) {
				const w = await handle.createWritable();
				await w.write(mov);
				await w.close();
			} else {
				const a = document.createElement("a");
				a.href = URL.createObjectURL(mov);
				a.download = fileName;
				document.body.appendChild(a);
				a.click();
				a.remove();
				setTimeout(() => URL.revokeObjectURL(a.href), 60000);
			}

			setPhase({
				kind: "done",
				message: `Saved ${handle ? handle.name : fileName} (${(mov.size / 1048576).toFixed(1)} MB, ${frames} frames)`,
			});
		} catch (err) {
			setPhase({ kind: "error", message: `Render failed: ${err instanceof Error ? err.message : String(err)}` });
		} finally {
			if (wasPlaying) play();
		}
	};

	const busy = phase.kind === "rendering" || phase.kind === "writing";
	const progress =
		phase.kind === "rendering" ? (phase.done / phase.total) * 0.95 : phase.kind === "writing" || phase.kind === "done" ? 1 : 0;

	return (
		<div>
			<nav className="topbar">
				<span className="brand-mark">
					<span className="glyph" aria-hidden="true"></span>
					<span className="word">servicenow</span>
				</span>
				<div className="topbar-right">
					<span className="topbar-tool mono">Opening Title Generator</span>
					<a className="back-link" href="/">
						← All tools
					</a>
				</div>
			</nav>

			<div className="app">
				<header className="app-header">
					<h1 className="display">Opening Title Generator</h1>
					<p>
						Type a title of one to four lines, one line per row. Preview the animation, then render a
						6.5-second MOV with an alpha channel in 4K (3840×2160) or 1080p (1920×1080), at any frame
						rate from 23.976 to 59.94 fps. At the end the whole card slides up and out, revealing
						whatever sits beneath it on your Premiere Pro timeline.
					</p>
				</header>

				<section className="roster-input">
					<label htmlFor="titleText">Title</label>
					<textarea
						id="titleText"
						spellCheck
						placeholder={DEFAULT_TEXT}
						value={text}
						onChange={(e) => setText(e.target.value)}
						rows={4}
					/>
					<span className={`hint${rawLines.length > MAX_LINES ? " hint-warn" : ""}`}>
						{rawLines.length > MAX_LINES
							? `Only the first ${MAX_LINES} lines are used (${rawLines.length} entered)`
							: `${rawLines.length} of ${MAX_LINES} lines`}
					</span>

					<div className="ot-options">
						<div className="ot-checks">
							<label className="checkbox-row">
								<input type="checkbox" checked={greenTop} onChange={(e) => setGreenTop(e.target.checked)} />
								Color the top line green
							</label>
							<label className="checkbox-row">
								<input type="checkbox" checked={showLogo} onChange={(e) => setShowLogo(e.target.checked)} />
								Include the ServiceNow logo
							</label>
							<label className="checkbox-row">
								<input type="checkbox" checked={showBg} onChange={(e) => setShowBg(e.target.checked)} />
								Include the background
							</label>
							<span className="hint">
								{customBgName ? `Using ${customBgName}. ` : "Using the built-in background. "}
								<button
									type="button"
									className="text-button"
									onClick={customBgName ? resetBg : () => bgInputRef.current?.click()}
								>
									{customBgName ? "Back to the built-in background" : "Use your own background plate"}
								</button>
							</span>
							<input ref={bgInputRef} type="file" accept="image/*" hidden onChange={handleBgFile} />
						</div>

						<div className="ot-selects">
						<label className="ot-select">
							Resolution
							<select value={resolution} onChange={(e) => setResolution(e.target.value as Resolution)}>
								{(Object.keys(RESOLUTIONS) as Resolution[]).map((r) => (
									<option key={r} value={r}>
										{RESOLUTIONS[r].label}
									</option>
								))}
							</select>
						</label>
						<label className="ot-select">
							Frame rate
							<select value={fps} onChange={(e) => setFps(e.target.value as Fps)}>
								{FPS_OPTIONS.map((f) => (
									<option key={f} value={f}>
										{f} fps
									</option>
								))}
							</select>
						</label>
						</div>
					</div>

					<span className={`hint${fontStatus.kind === "bad" ? " hint-warn" : ""}`}>{fontStatus.message}</span>
				</section>

				<section className="card ot-player">
					<div className="card-preview ot-stage">
						<canvas ref={canvasRef} width={1280} height={720} />
					</div>
					<div className="ot-transport">
						<button type="button" className="ghost" onClick={playing ? pause : play}>
							{playing ? "Pause" : "Play"}
						</button>
						<input
							ref={scrubRef}
							type="range"
							min={0}
							max={ANIM.duration * 1000}
							step={1}
							defaultValue={0}
							aria-label="Scrub"
							onInput={(e) => {
								pausedAtRef.current = Number((e.target as HTMLInputElement).value) / 1000;
								setPlaying(false);
								renderPreview(pausedAtRef.current);
							}}
						/>
						<span ref={timeRef} className="ot-time mono">
							0:00.00 / 0:06.50
						</span>
					</div>
					<div className="card-actions">
						<button type="button" className="primary" disabled={busy} onClick={renderAndSave}>
							{phase.kind === "rendering"
								? `Rendering frame ${phase.done} of ${phase.total}…`
								: phase.kind === "writing"
									? "Writing MOV…"
									: "Render & save…"}
						</button>
					</div>
					{phase.kind !== "idle" ? (
						<div className="progress-bar">
							<div className="progress-bar-fill" style={{ width: `${progress * 100}%` }} />
						</div>
					) : null}
					{phase.kind === "done" ? <div className="status status-done">{phase.message}</div> : null}
					{phase.kind === "error" ? <div className="status status-error">{phase.message}</div> : null}
				</section>
			</div>
		</div>
	);
};
