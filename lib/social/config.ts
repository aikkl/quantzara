import "server-only";

export type SocialPlatform = "instagram" | "x";
/** How an account is linked: Instagram Login, Facebook Login (all your Instagram accounts at once), or X. */
export type LinkMethod = "instagram" | "facebook" | "x";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://quantzara.com").replace(/\/$/, "");
export const IG_API_VERSION = process.env.INSTAGRAM_API_VERSION || "v26.0";

export const callbackUrl = (m: LinkMethod) => `${SITE_URL}/api/connect/${m}/callback`;

export const igConfig = () => ({
  appId: process.env.INSTAGRAM_APP_ID || "",
  appSecret: process.env.INSTAGRAM_APP_SECRET || "",
});

/** The Meta app's own ID and secret (App settings → Basic), not the Instagram app ID. */
export const fbConfig = () => ({
  appId: process.env.FACEBOOK_APP_ID || "",
  appSecret: process.env.FACEBOOK_APP_SECRET || "",
  /** Facebook Login for Business configuration; without it the classic scope list is used. */
  configId: process.env.FACEBOOK_LOGIN_CONFIG_ID || "",
});

export const xConfig = () => ({
  clientId: process.env.X_CLIENT_ID || "",
  clientSecret: process.env.X_CLIENT_SECRET || "",
});

/** Which link methods have their developer app credentials set on the server. */
export function configuredMethods(): Record<LinkMethod, boolean> {
  const key = !!process.env.TOKEN_ENCRYPTION_KEY;
  const ig = igConfig();
  const fb = fbConfig();
  const x = xConfig();
  return {
    instagram: key && !!ig.appId && !!ig.appSecret,
    facebook: key && !!fb.appId && !!fb.appSecret,
    x: key && !!x.clientId && !!x.clientSecret,
  };
}

export const platformOf = (m: LinkMethod): SocialPlatform => (m === "x" ? "x" : "instagram");
