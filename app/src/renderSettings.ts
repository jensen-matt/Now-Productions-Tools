// Global output settings for every lower third in the batch. The server
// (app/server.mjs) maps these keys to the actual fps / render scale.

export const RESOLUTIONS = [
	{ value: "1080p", label: "1080p (1920×1080)" },
	{ value: "4K", label: "4K (3840×2160)" },
] as const;
export type Resolution = (typeof RESOLUTIONS)[number]["value"];

export const FPS_OPTIONS = ["23.976", "24", "25", "29.97", "30", "59.94"] as const;
export type Fps = (typeof FPS_OPTIONS)[number];

export type RenderSettings = { resolution: Resolution; fps: Fps };

// Matches what the generator rendered before these settings existed.
export const DEFAULT_RENDER_SETTINGS: RenderSettings = { resolution: "1080p", fps: "29.97" };
