// Emotions clips are filed under in Portal Creation. Claude may add others; these come first.
export const EMOTIONS = [
  "happy", "laughing", "excited", "celebrating", "confident", "talking", "thinking", "focused",
  "sad", "crying", "stressed", "angry", "scared", "shocked", "tired", "walking", "driving", "idle",
] as const;

export const emotionLabel = (e: string) => e.charAt(0).toUpperCase() + e.slice(1);
