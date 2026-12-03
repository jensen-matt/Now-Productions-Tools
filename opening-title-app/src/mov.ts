/* Minimal QuickTime MOV writer: PNG codec, 32-bit RGBA, so the file keeps
   its alpha channel in Premiere Pro. Frames are written as one mdat chunk. */

const enc = new TextEncoder();
const u32 = (n: number) => {
	const b = new Uint8Array(4);
	new DataView(b.buffer).setUint32(0, n >>> 0);
	return b;
};
const u16 = (n: number) => {
	const b = new Uint8Array(2);
	new DataView(b.buffer).setUint16(0, n & 0xffff);
	return b;
};
const zeros = (n: number) => new Uint8Array(n);
const fourcc = (s: string) => enc.encode(s);
const cat = (...parts: Uint8Array[]) => {
	const len = parts.reduce((a, p) => a + p.length, 0);
	const out = new Uint8Array(len);
	let o = 0;
	for (const p of parts) {
		out.set(p, o);
		o += p.length;
	}
	return out;
};
const box = (type: string, ...kids: Uint8Array[]) => {
	const body = cat(...kids);
	return cat(u32(8 + body.length), fourcc(type), body);
};
const pascal = (s: string, fixed?: number) => {
	const b = enc.encode(s);
	const out = new Uint8Array(fixed || b.length + 1);
	out[0] = b.length;
	out.set(b, 1);
	return out;
};
const MATRIX = cat(u32(0x00010000), u32(0), u32(0), u32(0), u32(0x00010000), u32(0), u32(0), u32(0), u32(0x40000000));

export const FPS_OPTIONS = ["23.976", "24", "25", "29.97", "30", "59.94"] as const;
export type Fps = (typeof FPS_OPTIONS)[number];

/** [timescale, frame delta] for each frame rate. */
export const FPS_TIMING: Record<Fps, [number, number]> = {
	"23.976": [24000, 1001],
	"24": [24000, 1000],
	"25": [25000, 1000],
	"29.97": [30000, 1001],
	"30": [30000, 1000],
	"59.94": [60000, 1001],
};

export function buildMov(sizes: number[], width: number, height: number, timescale: number, delta: number) {
	const n = sizes.length;
	const dur = n * delta;
	const now = Math.floor(Date.now() / 1000) + 2082844800; // seconds since 1904
	const ftyp = box("ftyp", fourcc("qt  "), u32(0x00000200), fourcc("qt  "));
	const mdatSize = 8 + sizes.reduce((a, b) => a + b, 0);
	if (mdatSize > 0xffffffff) throw new Error("Output too large");
	const mdatHeader = cat(u32(mdatSize), fourcc("mdat"));
	const dataOffset = ftyp.length + 8;

	const mvhd = box("mvhd", u32(0), u32(now), u32(now), u32(timescale), u32(dur), u32(0x00010000), u16(0x0100), zeros(10), MATRIX, u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(2));
	const tkhd = box("tkhd", u32(0x0000000f), u32(now), u32(now), u32(1), u32(0), u32(dur), zeros(8), u16(0), u16(0), u16(0), u16(0), MATRIX, u32((width << 16) >>> 0), u32(height * 65536));
	const mdhd = box("mdhd", u32(0), u32(now), u32(now), u32(timescale), u32(dur), u16(0), u16(0));
	const hdlrM = box("hdlr", u32(0), fourcc("mhlr"), fourcc("vide"), fourcc("appl"), u32(0), u32(0), pascal("Apple Video Media Handler"));
	const vmhd = box("vmhd", u32(0x00000001), u16(0x0040), u16(0x8000), u16(0x8000), u16(0x8000));
	const hdlrD = box("hdlr", u32(0), fourcc("dhlr"), fourcc("alis"), fourcc("appl"), u32(0), u32(0), pascal("Apple Alias Data Handler"));
	const dinf = box("dinf", box("dref", u32(0), u32(1), box("alis", u32(0x00000001))));
	const sampleEntry = box(
		"png ",
		zeros(6), u16(1), // reserved, data reference index
		u16(0), u16(0), fourcc("appl"), // version, revision, vendor
		u32(0), u32(1024), // temporal quality, spatial quality (lossless)
		u16(width), u16(height),
		u32(72 << 16), u32(72 << 16), // 72 dpi
		u32(0), u16(1), // data size, frames per sample
		pascal("PNG", 32), // compressor name
		u16(32), // depth: 32 = RGB + alpha
		u16(0xffff), // no colour table
	);
	const stsd = box("stsd", u32(0), u32(1), sampleEntry);
	const stts = box("stts", u32(0), u32(1), u32(n), u32(delta));
	const stsc = box("stsc", u32(0), u32(1), u32(1), u32(n), u32(1));
	const stsz = box("stsz", u32(0), u32(0), u32(n), ...sizes.map(u32));
	const stco = box("stco", u32(0), u32(1), u32(dataOffset));
	const stbl = box("stbl", stsd, stts, stsc, stsz, stco);
	const minf = box("minf", vmhd, hdlrD, dinf, stbl);
	const mdia = box("mdia", mdhd, hdlrM, minf);
	const trak = box("trak", tkhd, mdia);
	const moov = box("moov", mvhd, trak);
	return { ftyp, mdatHeader, moov };
}
