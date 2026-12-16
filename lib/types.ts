export type Role = "distributor" | "admin";
export type ProfileStatus = "pending" | "approved" | "rejected";
export type Category = "rihan" | "founderx" | "foundersoft" | "zerosix" | "anime" | "pro" | "languages" | "founderquant" | "traders" | "tradezara";
export type Platform = "tiktok" | "instagram" | "youtube" | "x" | "facebook" | "other";
export type PostStatus = "submitted" | "verified" | "rejected";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  handles: string;
  languages: string;
  pitch: string;
  role: Role;
  status: ProfileStatus;
  content_style: Category | null;
  style_chosen_at: string | null;
  /** True for accounts made before RIHAN and FounderX were added: they still see the four original catalogs.
   *  Missing until migration 0018 runs, which counts as true. */
  legacy_catalogs?: boolean;
  created_at: string;
}

export interface Video {
  id: string;
  title: string;
  description: string;
  caption: string;
  hashtags: string;
  category: Category;
  language: string;
  video_path: string;
  thumbnail_path: string | null;
  duration_seconds: number | null;
  is_published: boolean;
  /** Set once the video was posted and its file and thumbnail were deleted. */
  file_deleted_at: string | null;
  created_at: string;
}

export interface Claim {
  id: string;
  video_id: string;
  distributor_id: string;
  downloaded_at: string | null;
  posted_at: string | null;
  created_at: string;
}

export interface Post {
  id: string;
  claim_id: string;
  video_id: string;
  distributor_id: string;
  platform: Platform;
  url: string;
  views: number;
  status: PostStatus;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

export type RefillStatus = "waiting" | "working" | "done" | "cancelled";

export interface RefillRequest {
  id: string;
  category: Category;
  source_video_id: string | null;
  status: RefillStatus;
  new_video_id: string | null;
  created_at: string;
  picked_at: string | null;
  done_at: string | null;
}

export interface ConnectorToken {
  id: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface CreationKit {
  id: string;
  title: string;
  category: Category;
  summary: string;
  process: string;
  voice_name: string;
  voice_settings: string;
  zip_path: string | null;
  voice_sample_path: string | null;
  video_path: string | null;
  thumbnail_path: string | null;
  duration_seconds: number | null;
  created_at: string;
}

export interface Character {
  id: string;
  name: string;
  description: string;
  avatar_path: string | null;
  created_at: string;
}

export interface Clip {
  id: string;
  character_id: string;
  emotion: string;
  tags: string;
  description: string;
  video_path: string;
  thumbnail_path: string | null;
  duration_seconds: number | null;
  source: string;
  created_at: string;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  mood: string;
  genre: string;
  duration_seconds: number | null;
  audio_path: string;
  source: string;
  source_url: string;
  license: string;
  license_url: string;
  credit: string;
  created_at: string;
}
