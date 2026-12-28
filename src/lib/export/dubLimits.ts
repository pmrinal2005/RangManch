/** Shared by the page and the server. */
export const MAX_DUB_SECONDS = 180;
/** Upload piece size: under the 4.5 MB request limit of serverless hosts. */
export const UPLOAD_CHUNK = 3_600_000;
/** Standard API rate: ₹40 (credits) per minute of source per target language. */
export const dubCredits = (seconds: number) => Math.ceil((Math.ceil(seconds) * 40) / 60);
