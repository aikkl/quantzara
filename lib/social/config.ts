import "server-only";

export type SocialPlatform = "instagram" | "x";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://quantzara.com").replace(/\/$/, "");
export const IG_API_VERSION = process.env.INSTAGRAM_API_VERSION || "v26.0";

export const callbackUrl = (p: SocialPlatform) => `${SITE_URL}/api/connect/${p}/callback`;

export const igConfig = () => ({
  appId: process.env.INSTAGRAM_APP_ID || "",
  appSecret: process.env.INSTAGRAM_APP_SECRET || "",
});

export const xConfig = () => ({
  clientId: process.env.X_CLIENT_ID || "",
  clientSecret: process.env.X_CLIENT_SECRET || "",
});

/** Which platforms have their developer app credentials set on the server. */
export function configuredPlatforms(): Record<SocialPlatform, boolean> {
  const ig = igConfig();
  const x = xConfig();
  const key = !!process.env.TOKEN_ENCRYPTION_KEY;
  return { instagram: key && !!ig.appId && !!ig.appSecret, x: key && !!x.clientId && !!x.clientSecret };
}
