// Site theme registry. The active theme is selected at build time with
// PUBLIC_COMAIL_THEME (default: ACTIVE_THEME below). Colors and the
// mascot tagline live in ./<theme>.json; the background sprites and
// Cammie paths live in ./assets/<theme>.json. Both are plain JSON so a
// holiday skin can be reviewed and swapped without touching component
// code.
//
// Import attributes keep this module loadable by plain Node (the release
// and contract scripts run without a bundler) as well as by Vite.
import defaultThemeConfig from "./default.json" with { type: "json" };
import halloweenThemeConfig from "./halloween.json" with { type: "json" };
import mxmasThemeConfig from "./mxmas.json" with { type: "json" };
import defaultAssets from "./assets/default.json" with { type: "json" };
import halloweenAssets from "./assets/halloween.json" with { type: "json" };
import mxmasAssets from "./assets/mxmas.json" with { type: "json" };

export interface DocsPalette {
  bg: string;
  bgNav: string;
  bgSidebar: string;
  bgInlineCode: string;
  text: string;
  textAccent: string;
  textInvert: string;
  white: string;
  hairline: string;
  hairlineLight: string;
  hairlineShade: string;
  gray1: string;
  gray2: string;
  gray3: string;
  gray4: string;
  gray5: string;
  gray6: string;
  gray7: string;
  accent: string;
  accentHigh: string;
  accentLow: string;
  asidesTextAccent: string;
}

export interface ThemeColors {
  brand: {
    /** Primary accent: links, focus rings, action buttons. Also the
     *  canvas tint for the envelope swarm, so keep it a hex value. */
    lightBlue: string;
    /** Secondary accent / text on light surfaces. */
    darkBlue: string;
    /** Primary ink: body copy, headings, high-contrast borders. */
    darkestBlue: string;
    /** Warm highlight: badges, callouts, hover states. */
    yellow: string;
    /** Page background. */
    background: string;
  };
  semantic: {
    muted: string;
    line: string;
    surface: string;
    accentSoft: string;
    selectionBg: string;
    selectionInk: string;
    suggestionHover: string;
    suggestionAvatar: string;
    suggestionMuted: string;
    skeletonShine: string;
  };
  status: {
    success: string;
    warning: string;
    danger: string;
    dangerBg: string;
    dangerBorder: string;
    warningBg: string;
    warningBorder: string;
    successBg: string;
    successBorder: string;
  };
  docs: { light: DocsPalette; dark: DocsPalette };
}

export interface ThemeAssets {
  cammie: {
    /** Hero/illustration artwork. */
    hero: string;
    /** Static artwork used when reduced motion is requested. */
    static: string;
    /** Navbar icon-size artwork. */
    icon: string;
    faviconPng: string;
    faviconWebp: string;
    /** Local source path for Starlight's optimized docs logo. */
    docsLogo: string;
  };
  /** Background sprites drawn behind the marketing hero. Same-origin
   *  artwork the swarm reads into a canvas. */
  background: {
    /** Sprite image paths, served from the built site. Artwork that ships
     *  its own alpha (WebP/PNG with a transparent background) keeps that
     *  transparency and its colors; artwork on an opaque white background
     *  (the mail GIFs) is keyed out by darkness. */
    sprites: string[];
    /** "tint" recolors every sprite to brand.lightBlue; "native" keeps the
     *  artwork's own colors so a holiday skin can use its own palette. */
    mode: "tint" | "native";
    /** Multiplier on the hero particles' base size. 1 is the default
     *  skin's scale; raise it for artwork that reads too small. */
    spriteScale: number;
  };
}

export interface ThemeCopy {
  /** Speech bubble shown above the hero mascot. */
  mascotTagline: string;
}

export interface Theme {
  name: string;
  copy: ThemeCopy;
  colors: ThemeColors;
  assets: ThemeAssets;
}

// JSON imports widen `background.mode` to string. Routing the shipped
// configs through this helper keeps the theme typed and fails the build on
// a sprite mode the hero canvas cannot render.
function toAssets(config: typeof defaultAssets): ThemeAssets {
  const mode = config.background.mode;
  if (mode !== "tint" && mode !== "native") {
    throw new Error(`Unknown background sprite mode "${mode}"; use "tint" or "native".`);
  }
  const spriteScale = config.background.spriteScale;
  if (typeof spriteScale !== "number" || !Number.isFinite(spriteScale) || spriteScale <= 0) {
    throw new Error(
      `Background spriteScale must be a positive number; received "${spriteScale}".`,
    );
  }
  return {
    cammie: config.cammie,
    background: { sprites: config.background.sprites, mode, spriteScale },
  };
}

const THEMES: Record<string, Theme> = {
  default: { ...defaultThemeConfig, assets: toAssets(defaultAssets) },
  halloween: { ...halloweenThemeConfig, assets: toAssets(halloweenAssets) },
  mxmas: { ...mxmasThemeConfig, assets: toAssets(mxmasAssets) },
};

export const themeNames: string[] = Object.keys(THEMES);

// Builds use this theme unless PUBLIC_COMAIL_THEME selects another registered theme.
export const ACTIVE_THEME = "default";

/** Look up a registered theme; unknown names fail the build instead of
 *  silently shipping the default palette. */
export function resolveTheme(name: string): Theme {
  const selected = THEMES[name];
  if (!selected) {
    throw new Error(
      `Unknown PUBLIC_COMAIL_THEME "${name}". Available themes: ${themeNames.join(", ")}.`,
    );
  }
  return selected;
}

function requestedTheme(): string {
  // The Node build path reads process.env; client bundles fall back to
  // the PUBLIC_ value Vite inlines. Both name the same variable.
  const fromProcess =
    typeof process !== "undefined" ? process.env?.PUBLIC_COMAIL_THEME : undefined;
  const fromVite = import.meta.env?.PUBLIC_COMAIL_THEME as string | undefined;
  return (fromProcess ?? fromVite ?? ACTIVE_THEME).trim() || ACTIVE_THEME;
}

export const themeName = requestedTheme();
export const theme: Theme = resolveTheme(themeName);

function kebab(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function declarations<T extends object>(prefix: string, values: T): string[] {
  return Object.entries(values).map(([key, value]) => `\t${prefix}${kebab(key)}: ${value};`);
}

/**
 * Serialize a theme into the custom properties consumed by globals.css,
 * starlight-comail.css, and component styles. Kept as a plain string so
 * both Astro layouts and the Starlight config can inject the same tokens.
 */
export function themeCss(active: Theme = theme): string {
  const body = [
    ...declarations("--brand-", active.colors.brand),
    ...declarations("--", active.colors.semantic),
    ...declarations("--status-", active.colors.status),
    ...declarations("--docs-light-", active.colors.docs.light),
    ...declarations("--docs-dark-", active.colors.docs.dark),
  ];
  return `/* Generated from packages/ui/src/theme/${active.name}.json. */\n:root {\n${body.join("\n")}\n}\n`;
}
