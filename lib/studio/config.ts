// Shared between the Studio page and the server: which models and effort levels can be picked.
export const STUDIO_MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", note: "Best balance for full videos · $4 / $20 per M tokens" },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2", note: "Most capable, about 2× Opus · $8 / $40" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", note: "Faster and half the price of Opus · $2 / $10" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", note: "Cheapest, for simple edits · $0.10 / $0.50" },
] as const;

export const STUDIO_EFFORTS = [
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
  { id: "xhigh", label: "Extra" },
  { id: "max", label: "Max" },
] as const;

export type StudioModel = (typeof STUDIO_MODELS)[number]["id"];
export type StudioEffort = (typeof STUDIO_EFFORTS)[number]["id"];

export const isStudioModel = (m: string): m is StudioModel => STUDIO_MODELS.some((x) => x.id === m);
export const isStudioEffort = (e: string): e is StudioEffort => STUDIO_EFFORTS.some((x) => x.id === e);
