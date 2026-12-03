/* Canvas renderer for the opening title. Everything is drawn in 4K space
   (3840×2160); the preview just scales the context down. Layout and timing
   were measured from the 4K reference frames. */

export const W = 3840;
export const H = 2160;

const LAYOUT = {
	textX: 218, // text origin (ink of "S" lands at ~227px)
	ascender: 277, // height of a lowercase "l" above the baseline; type size is calibrated to this
	firstBaseline: 775, // 4-line reference: line 1 baseline
	lineStep: 331, // baseline-to-baseline distance
	maxWidth: 3840 - 440, // long lines shrink the whole title to fit inside this
	logoBig: { x: 236, y: 947, width: 1287 }, // frame 0: large, vertically centred
	logoSmall: { x: 240, y: 177, width: 426 }, // resting position, top left
	green: "#63DF4E",
	white: "#FFFFFF",
	strokeWidth: 2.5, // outline stroke (px at 4K)
};

// Seconds — 6.5 s total.
export const ANIM = {
	duration: 6.5,
	logo: { start: 0.61, dur: 1.15 }, // holds large, then eases to the top left
	rise: {
		start: 1.2, // outlines start moving in
		offsets: [0, 0.05, 0.1, 0.15], // per-line stagger
		dur: 0.94,
		distance: 800,
		fadeIn: 0.2,
	},
	fill: { start: 2.09, stagger: 0.15 }, // each line switches to solid in one frame, top to bottom
	exitBg: { start: 5.3, dur: 1.2 }, // whole card slides up out of frame
	exitFg: { start: 5.38, dur: 1.12 }, // logo + text follow a beat behind
};

export const MAX_LINES = 4;

export type TitleState = {
	lines: string[];
	greenTop: boolean;
	showLogo: boolean;
	showBg: boolean;
	family: string;
	bgImg: HTMLImageElement | null;
};

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const easeOutCubic = (p: number) => 1 - Math.pow(1 - p, 3);
const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const lerp = (a: number, b: number, e: number) => a + (b - a) * e;

// Official ServiceNow logo vectors, drawn natively for crisp 4K output.
const poly = (pts: string) => {
	const n = pts.trim().split(/\s+/).map(Number);
	let d = `M${n[0]} ${n[1]}`;
	for (let i = 2; i < n.length; i += 2) d += `L${n[i]} ${n[i + 1]}`;
	return d + "Z";
};
const LOGO_VIEW = { w: 132, h: 20 };
const LOGO_SHAPES = [
	{ d: "M32.022,6.391a5.626,5.626,0,0,0-3.61,1.3V6.523H25.119V19.35h3.425v-8.2a4.073,4.073,0,0,1,3.109-1.588,3.494,3.494,0,0,1,1.374.206V6.479a5.851,5.851,0,0,0-1.005-.088", f: "#ffffff", eo: true },
	{ d: "M2.16,15.436a5.369,5.369,0,0,0,3.5,1.269c.922,0,1.633-.45,1.633-1.084,0-1.931-6.191-1.243-6.191-5.369,0-2.459,2.371-3.993,4.9-3.993a7.9,7.9,0,0,1,4.32,1.3L8.72,10.04a4.3,4.3,0,0,0-2.45-.872c-.948,0-1.739.37-1.739,1.031,0,1.666,6.192,1.005,6.192,5.448,0,2.46-2.4,3.967-5.085,3.967A8.815,8.815,0,0,1,.5,17.9Z", f: "#ffffff", eo: true },
	{ d: "M23.657,12.817c0-3.57-2.5-6.558-6.034-6.558-3.794,0-6.218,3.12-6.218,6.691A6.4,6.4,0,0,0,18.1,19.614a6.919,6.919,0,0,0,5.243-2.3l-1.95-1.957a4.515,4.515,0,0,1-3.214,1.481A3.36,3.36,0,0,1,14.725,13.8h8.853A5.735,5.735,0,0,0,23.657,12.817Zm-8.774-1.533a2.775,2.775,0,0,1,2.74-2.248,2.552,2.552,0,0,1,2.53,2.248Z", f: "#ffffff", eo: true },
	{ d: poly("41.19 14.351 44.694 6.523 48.252 6.523 42.376 19.35 40.005 19.35 34.129 6.523 37.686 6.523 41.19 14.351"), f: "#ffffff", eo: true },
	{ d: "M51.128.5A2.2,2.2,0,1,1,48.888,2.7,2.2,2.2,0,0,1,51.128.5", f: "#ffffff", eo: true },
	{ d: "M49.415 6.523h3.425v12.827h-3.425Z", f: "#ffffff", eo: false },
	{ d: "M67,16.731a6.766,6.766,0,0,1-5.8,2.883,6.68,6.68,0,1,1,.026-13.355,6.808,6.808,0,0,1,5.375,2.565l-2.424,2.142a3.7,3.7,0,0,0-2.951-1.534A3.433,3.433,0,0,0,57.78,12.95a3.383,3.383,0,0,0,3.531,3.49,3.741,3.741,0,0,0,3.056-1.692Z", f: "#ffffff", eo: true },
	{ d: "M79.442,17.313a6.918,6.918,0,0,1-5.243,2.3,6.4,6.4,0,0,1-6.692-6.664c0-3.571,2.424-6.691,6.218-6.691,3.53,0,6.033,2.988,6.033,6.558a5.635,5.635,0,0,1-.079.979H70.826a3.36,3.36,0,0,0,3.452,3.041,4.52,4.52,0,0,0,3.215-1.481Zm-3.188-6.029a2.551,2.551,0,0,0-2.529-2.248,2.774,2.774,0,0,0-2.74,2.248Z", f: "#ffffff", eo: true },
	{ d: "M81.12,19.35V6.523h3.293V7.554a5.625,5.625,0,0,1,3.609-1.295,5.747,5.747,0,0,1,4.427,2.063,6.482,6.482,0,0,1,1.317,4.5V19.35H90.341v-6.8a3.11,3.11,0,0,0-.764-2.407,2.69,2.69,0,0,0-1.923-.714,4.076,4.076,0,0,0-3.109,1.587V19.35Z", f: "#ffffff", eo: true },
	{ d: "M102.586,6.259A7.5,7.5,0,0,0,97.419,19.21a1.481,1.481,0,0,0,1.926.1,5.355,5.355,0,0,1,6.394,0,1.485,1.485,0,0,0,1.937-.113,7.5,7.5,0,0,0-5.09-12.94M102.542,17.5a3.637,3.637,0,0,1-3.734-3.733,3.734,3.734,0,1,1,7.468,0,3.637,3.637,0,0,1-3.734,3.733", f: "#62d84e", eo: true },
	{ d: poly("116.788 19.35 114.237 19.35 109.15 6.523 112.57 6.523 115.359 13.853 118.094 6.523 120.952 6.523 123.662 13.853 126.475 6.523 129.896 6.523 124.809 19.35 122.258 19.35 119.523 12.046 116.788 19.35"), f: "#ffffff", eo: true },
	{ d: "M129.935,17.9h-.289v.543H129.4V16.957h.6a.476.476,0,0,1,.478.478.469.469,0,0,1-.295.432l.338.579h-.268Zm-.289-.219H130a.249.249,0,0,0,0-.5h-.351Z", f: "#ffffff", eo: false },
	{ d: "M129.9,16.348a1.379,1.379,0,1,1-1.378,1.379,1.381,1.381,0,0,1,1.378-1.379m0-.218a1.6,1.6,0,1,0,1.6,1.6,1.6,1.6,0,0,0-1.6-1.6Z", f: "#ffffff", eo: false },
].map((s) => ({ ...s, path: new Path2D(s.d) }));

const measureCtx = document.createElement("canvas").getContext("2d")!;
const fontStr = (family: string, size: number) => `700 ${size}px ${family}, Arial, sans-serif`;

function computeLayout(state: TitleState) {
	measureCtx.font = fontStr(state.family, 400);
	const asc = measureCtx.measureText("l").actualBoundingBoxAscent || 300;
	let size = (400 * LAYOUT.ascender) / asc; // calibrate type size to the reference
	measureCtx.font = fontStr(state.family, size);
	const capRef = measureCtx.measureText("H").actualBoundingBoxAscent || size * 0.7;
	const centerY = (LAYOUT.firstBaseline - capRef + LAYOUT.firstBaseline + 3 * LAYOUT.lineStep) / 2;
	const widest = Math.max(1, ...state.lines.map((l) => measureCtx.measureText(l).width));
	const scale = widest > LAYOUT.maxWidth ? LAYOUT.maxWidth / widest : 1;
	size *= scale;
	const capH = capRef * scale;
	const step = LAYOUT.lineStep * scale;
	const blockH = capH + (state.lines.length - 1) * step;
	return { size, step, scale, firstBaseline: centerY - blockH / 2 + capH };
}

/** Draws the frame at time t (seconds) into ctx, in 4K coordinates. */
export function drawFrame(ctx: CanvasRenderingContext2D, t: number, state: TitleState) {
	ctx.clearRect(0, 0, W, H);
	const bgY = -H * easeInOutCubic(clamp((t - ANIM.exitBg.start) / ANIM.exitBg.dur));
	const fgY = -H * easeInOutCubic(clamp((t - ANIM.exitFg.start) / ANIM.exitFg.dur));

	if (state.showBg && state.bgImg) {
		ctx.imageSmoothingEnabled = true;
		ctx.imageSmoothingQuality = "high";
		ctx.drawImage(state.bgImg, 0, bgY, W, H);
	}

	// Logo: large and centred, then shrinks to the top left.
	if (state.showLogo) {
		const e = easeInOutCubic(clamp((t - ANIM.logo.start) / ANIM.logo.dur));
		const B = LAYOUT.logoBig;
		const S = LAYOUT.logoSmall;
		const w = lerp(B.width, S.width, e);
		const s = w / LOGO_VIEW.w;
		ctx.save();
		ctx.translate(lerp(B.x, S.x, e), lerp(B.y, S.y, e) + fgY);
		ctx.scale(s, s);
		for (const sh of LOGO_SHAPES) {
			ctx.fillStyle = sh.f;
			ctx.fill(sh.path, sh.eo ? "evenodd" : "nonzero");
		}
		ctx.restore();
	}

	// Title: green outlines rise into place, then fill solid.
	if (!state.lines.length) return;
	const L = computeLayout(state);
	ctx.font = fontStr(state.family, L.size);
	ctx.textBaseline = "alphabetic";
	ctx.lineJoin = "miter";
	state.lines.forEach((text, i) => {
		const st = ANIM.rise.start + ANIM.rise.offsets[i];
		if (t < st) return;
		const e = easeOutCubic(clamp((t - st) / ANIM.rise.dur));
		const appear = easeOutCubic(clamp((t - st) / ANIM.rise.fadeIn));
		const solid = t >= ANIM.fill.start + i * ANIM.fill.stagger; // instant switch, no reveal
		const y = L.firstBaseline + i * L.step + (1 - e) * ANIM.rise.distance + fgY;
		if (y - L.size > H || y + L.size < 0) return;
		ctx.save();
		ctx.globalAlpha = appear;
		if (solid) {
			ctx.fillStyle = i === 0 && state.greenTop ? LAYOUT.green : LAYOUT.white;
			ctx.fillText(text, LAYOUT.textX, y);
		} else {
			ctx.strokeStyle = LAYOUT.green;
			ctx.lineWidth = LAYOUT.strokeWidth * L.scale;
			ctx.strokeText(text, LAYOUT.textX, y);
		}
		ctx.restore();
	});
}
