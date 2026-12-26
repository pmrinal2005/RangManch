import localFont from "next/font/local";
import { within } from "./api";
import type { Lang } from "./contracts";

/**
 * All fonts are self-hosted: the files come from the @fontsource-variable npm
 * packages, so no binaries live in this repository. Each Indic face declares
 * its unicode-range, so a browser downloads a script only when that script is
 * on screen (or when the canvas asks for it through loadStageFont).
 */
const urbanist = localFont({
  src: "../../node_modules/@fontsource-variable/urbanist/files/urbanist-latin-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  variable: "--font-urbanist",
});
const devanagari = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-deva",
  declarations: [{ prop: "unicode-range", value: "U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20B9,U+25CC,U+A8E0-A8FF" }],
});
const bengali = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-bengali/files/noto-sans-bengali-bengali-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-beng",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965,U+0980-09FE,U+200C-200D,U+25CC" }],
});
const tamil = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-tamil/files/noto-sans-tamil-tamil-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-taml",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965,U+0B82-0BFA,U+200C-200D,U+25CC" }],
});
const telugu = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-telugu/files/noto-sans-telugu-telugu-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-telu",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965,U+0C00-0C7F,U+200C-200D,U+25CC" }],
});
const gujarati = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-gujarati/files/noto-sans-gujarati-gujarati-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-gujr",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965,U+0A80-0AFF,U+200C-200D,U+25CC" }],
});
const kannada = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-kannada/files/noto-sans-kannada-kannada-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-knda",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965,U+0C80-0CF3,U+200C-200D,U+25CC" }],
});
const malayalam = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-malayalam/files/noto-sans-malayalam-malayalam-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-mlym",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965,U+0D00-0D7F,U+200C-200D,U+25CC" }],
});
const gurmukhi = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-gurmukhi/files/noto-sans-gurmukhi-gurmukhi-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-guru",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965,U+0A01-0A76,U+200C-200D,U+25CC" }],
});
const oriya = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-oriya/files/noto-sans-oriya-oriya-wght-normal.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-orya",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965,U+0B01-0B77,U+200C-200D,U+25CC" }],
});

const scripts = [devanagari, bengali, tamil, telugu, gujarati, kannada, malayalam, gurmukhi, oriya];

/** Class names that expose every font variable. Put these on <html>. */
export const fontVariables = [urbanist, ...scripts].map((f) => f.variable).join(" ");

const byLang: Record<Lang, string> = {
  hi: devanagari.style.fontFamily,
  mr: devanagari.style.fontFamily,
  bn: bengali.style.fontFamily,
  ta: tamil.style.fontFamily,
  te: telugu.style.fontFamily,
  gu: gujarati.style.fontFamily,
  kn: kannada.style.fontFamily,
  ml: malayalam.style.fontFamily,
  pa: gurmukhi.style.fontFamily,
  or: oriya.style.fontFamily,
  en: urbanist.style.fontFamily,
};

/** Font stack for text drawn on the canvas. */
export function stageFont(lang: Lang): string {
  return lang === "en" ? `${byLang.en}, sans-serif` : `${byLang[lang]}, ${byLang.en}, sans-serif`;
}

/** Resolves once the script is usable by canvas text. Never rejects. */
export async function loadStageFont(lang: Lang, sample: string): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const stack = stageFont(lang);
  try {
    await within<unknown>(
      Promise.all([document.fonts.load(`600 25px ${stack}`, sample), document.fonts.load(`700 16px ${byLang.en}`, "Ag")]),
      4000,
      null,
    );
  } catch {
    // A missing font falls back to the system face. The story still plays.
  }
}
