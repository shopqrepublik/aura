import { Cormorant_Garamond } from "next/font/google";
import localFont from "next/font/local";

// Used by the recap, the journey and the share cards only, so not preloaded.
const italic = Cormorant_Garamond({ subsets: ["latin"], weight: ["400"], style: ["italic"], display: "swap", preload: false });
const figures = localFont({ src: "./fonts/cormorant-lining-figures.woff2", weight: "400", display: "swap", preload: false, adjustFontFallback: false });

export const ITALIC_FAMILY = italic.style.fontFamily;
export const FIGURES_FAMILY = figures.style.fontFamily;
/** The editorial serif with digits that cannot be mistaken for letters. */
export const SERIF_FAMILY = `${FIGURES_FAMILY}, var(--font-editorial)`;
