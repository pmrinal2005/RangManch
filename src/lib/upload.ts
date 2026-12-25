/**
 * Types accepted by Sarvam Document AI for extraction, checked against
 * docs.sarvam.ai (Languages, Formats & Limits): PDF, PNG, JPEG and ZIP.
 * ZIP is left out because the drill takes a single page. The service allows
 * larger files, but Vercel functions accept bodies of about 4.5 MB.
 */
export const ACCEPTED_TYPES = ["application/pdf", "image/png", "image/jpeg"];
export const MAX_PAGE_BYTES = 4 * 1024 * 1024;
