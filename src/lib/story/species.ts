/**
 * Reference guide for common animals and story objects: natural colours,
 * the features that define them, and how tall they stand next to a person
 * (an adult is 205 stage units, a child 160).
 *
 * No imports on purpose: the server, the offline checks and the drawing
 * bake-off all run exactly this file.
 */

export interface SubjectColors {
  primary: string;
  secondary: string;
  accent: string;
  light: string;
}

export interface Species {
  name: string;
  aliases: string[];
  colors: SubjectColors;
  /** Said to the drawing model, in the same colour slots it paints with. */
  features: string;
  /** Height on stage. */
  size: number;
  /** Colour words that only describe the natural look, so they change nothing. */
  natural: string[];
  alive: boolean;
}

type Row = [names: string, primary: string, secondary: string, accent: string, light: string, size: number, natural: string, features: string];

// prettier-ignore
const ANIMALS: Row[] = [
  ["lion", "#E2A33C", "#A4521F", "#5A2E17", "#F8E3B4", 170, "golden gold yellow tan orange brown", "tawny golden body (primary), huge shaggy rust mane all round the head (secondary), pale muzzle (light), long low four-legged body, straight tail with a dark tuft (accent)"],
  ["tiger", "#F0852A", "#2E241F", "#E86A6A", "#FFF3DF", 168, "orange golden gold yellow black", "orange body (primary) with bold black stripes (secondary), white cheeks and belly (light), NO mane, small round ears, long striped tail"],
  ["elephant", "#9AA4B2", "#77808F", "#E8A2B2", "#F6F1E6", 228, "grey gray silver", "enormous grey dome body (primary), huge fan ears (secondary) with pink inside (accent), long curling trunk, ivory tusks (light), thick pillar legs, thin tail"],
  ["monkey|ape|langur|chimpanzee", "#8B5A3C", "#6A3F28", "#D9707A", "#F0CBA0", 115, "brown tan", "small slim brown body (primary), peach face patch and belly (light), big round side ears, long thin arms, very long tail curled high in the air, sitting upright or crouching"],
  ["dog|puppy", "#C68A52", "#7A4B2A", "#D9453B", "#F7E8CF", 112, "brown tan", "tan body (primary), long floppy hanging ears (secondary), long snout with black nose, red collar (accent), tail up"],
  ["cat|kitten", "#E3954B", "#B5672B", "#E87C8E", "#FBEBD3", 90, "orange ginger brown", "ginger body (primary), pointed triangle ears, whiskers, long curving tail"],
  ["rabbit|bunny|hare", "#D9D2C8", "#A99E92", "#F2A0AE", "#FFFAF2", 82, "grey gray white", "very long upright ears with pink inside (accent), round soft body (primary), cotton-ball tail (light), big back feet"],
  ["crow|raven", "#35323F", "#55576A", "#7A84A0", "#E9E6EF", 74, "black grey gray", "glossy black bird (primary), folded wing (accent), stout dark beak, fan tail, two thin legs"],
  ["peacock", "#2563B8", "#2F9C7C", "#F2B530", "#E8F6F2", 130, "blue green teal", "blue neck and body (primary), huge fan of green tail feathers (secondary) with golden eye spots (accent), small head crest"],
  ["parrot|parakeet", "#3FA650", "#2E7D3C", "#E4483B", "#F4E27A", 68, "green", "bright green bird (primary), hooked red beak (accent), long pointed tail"],
  ["sparrow", "#A9764C", "#6E4A30", "#D8A15A", "#F1E3CD", 52, "brown", "tiny round brown bird, pale belly (light), short tail"],
  ["pigeon|dove", "#9DA7BA", "#6F7A92", "#8E6BB0", "#EEF0F5", 66, "grey gray", "plump grey bird, small head, purple neck band (accent)"],
  ["owl", "#8C6A4A", "#5F452F", "#F2B530", "#EBD9BB", 80, "brown", "round upright body, huge eyes in a pale face disc (light), two ear tufts"],
  ["hen|chicken|chick", "#C9793E", "#8E4E26", "#D8382F", "#F8E6C8", 80, "brown red", "round bird, small red comb (accent), short upturned tail"],
  ["rooster|cock", "#B8472E", "#1F6E5A", "#D8382F", "#F4C24F", 92, "red brown", "tall red comb and wattle (accent), arched green tail feathers (secondary)"],
  ["duck|duckling", "#F3D45A", "#E08A2E", "#C76A1E", "#FFF6CF", 80, "yellow", "yellow body, flat orange bill (secondary), webbed feet"],
  ["cow", "#F1ECE2", "#5A4638", "#E8A0A8", "#FFFDF6", 172, "white", "white body (primary) with dark patches (secondary), pink muzzle (accent), short horns, hump"],
  ["buffalo|bull|ox", "#4B4650", "#2F2B35", "#B9A58C", "#8C8794", 180, "black grey gray dark", "heavy dark body, large curved horns (accent)"],
  ["goat", "#D8C7AA", "#8A6B4C", "#B58A63", "#F6EEDF", 115, "brown tan", "slim body, short horns, beard, upright tail"],
  ["sheep|lamb", "#F2EDE2", "#4C423C", "#E8A0A8", "#FFFDF6", 112, "white", "cloud-like woolly body, dark face and legs (secondary)"],
  ["pig|piglet", "#EDA0AA", "#C9707E", "#A94F61", "#F8C9CF", 110, "pink", "round pink body, flat snout, curly tail"],
  ["horse|pony", "#9B5F34", "#3E2A1E", "#C9885A", "#F0DCC0", 182, "brown", "long legs, flowing dark mane and tail (secondary)"],
  ["donkey", "#9A8F86", "#5C534C", "#C9B9A8", "#EFE8DD", 148, "grey gray brown", "very long ears, short mane, pale muzzle"],
  ["camel", "#C99A5B", "#96693A", "#D9453B", "#EBD3A6", 210, "brown tan sandy golden", "tall sandy body with one big hump, long curved neck"],
  ["giraffe", "#F1C45A", "#9A5B2C", "#7A4320", "#FBE9B8", 246, "yellow golden gold orange", "very long neck, brown patches (secondary), small horns"],
  ["zebra", "#F4F1EA", "#2E2A33", "#6B6472", "#FFFFFF", 170, "white black", "white horse shape with black stripes (secondary)"],
  ["deer|fawn", "#C07F45", "#8A5528", "#6E4522", "#F6E6CB", 150, "brown tan", "slender legs, branching antlers (accent), white spots"],
  ["bear", "#7B4F33", "#54331F", "#C88F62", "#D9B48C", 176, "brown", "bulky body, round ears, short tail, pale snout"],
  ["fox", "#E0692A", "#8F3A18", "#2E2A33", "#FFF1DC", 102, "orange red", "pointed ears and snout, huge bushy tail with a white tip"],
  ["wolf", "#8D909B", "#5B5E69", "#C9CCD4", "#E9EAEE", 128, "grey gray", "lean body, pointed ears, long snout, bushy low tail"],
  ["squirrel", "#B8713D", "#8A4F26", "#5E3418", "#F3DEC0", 64, "brown", "huge curled bushy tail, tiny upright body"],
  ["mouse|rat", "#A7A0A8", "#7D7580", "#EE9CAA", "#E9E4EA", 50, "grey gray", "tiny body, big round ears, thin long tail"],
  ["turtle|tortoise", "#6E9A4A", "#8B5E34", "#4C6B32", "#D9D08A", 72, "green brown", "domed patterned shell (secondary), short legs, small head (primary)"],
  ["frog|toad", "#5BAA45", "#3C7F30", "#E4572E", "#D9EE9B", 56, "green", "squat green body, bulging eyes on top, folded long back legs"],
  ["snake|python|cobra", "#6FA04B", "#3F6B2E", "#E4483B", "#E5E39A", 80, "green", "long coiled body, forked red tongue (accent)"],
  ["crocodile|alligator", "#5F8A45", "#3D5E30", "#C9D38A", "#D8D89A", 100, "green", "long low body, huge toothy jaws, ridged back and tail"],
  ["fish", "#F08A3C", "#D35F22", "#3F7FD6", "#FFD9A8", 64, "orange", "oval body, forked tail, fins"],
  ["dragon", "#3E9E6E", "#C8452F", "#F2B530", "#F3E9A8", 222, "green", "scaly body, wings, horns, long spiked tail"],
  ["butterfly", "#E4572E", "#F2A03D", "#2E2A33", "#FBE3B5", 50, "orange", "two big patterned wings, thin body, antennae"],
  ["bee", "#F4C430", "#2E2A33", "#8FBBE8", "#FFF3B8", 42, "yellow golden black", "striped round body, small wings, stinger"],
  ["ant", "#8A3B27", "#5C2416", "#C46A4E", "#E0A48E", 40, "red brown black", "three round segments, six legs, antennae"],
];

// prettier-ignore
const THINGS: Row[] = [
  ["mango", "#F4A824", "#E5622B", "#4C9A57", "#FFD968", 50, "yellow orange golden gold", "kidney-shaped golden fruit (primary) with a red blush (secondary), short stalk and one green leaf (accent)"],
  ["banana", "#F4D03F", "#C9A227", "#6B8E3A", "#FFF3B0", 50, "yellow", "long curved yellow fruit with a brown tip"],
  ["apple", "#D8392F", "#A8241F", "#4C9A57", "#F59A8E", 46, "red", "round red fruit, stalk and leaf"],
  ["orange", "#F28C28", "#D96F12", "#4C9A57", "#FFC27D", 46, "orange", "round dimpled orange fruit, tiny leaf"],
  ["coconut", "#8A5A36", "#5F3B21", "#4C9A57", "#D9B48C", 54, "brown", "round hairy brown nut with three dots"],
  ["watermelon", "#3E8E4E", "#1F5E30", "#E4483B", "#BFE3A0", 66, "green", "large oval green fruit with dark stripes"],
  ["pumpkin", "#E87D23", "#B85B12", "#4C9A57", "#F7B267", 70, "orange", "squat ribbed pumpkin with a green stalk"],
  ["ball", "#E4483B", "#F7B538", "#3F7FD6", "#FFF8EA", 56, "red", "round ball with two curved bands"],
  ["drum|dhol", "#A8452E", "#E8C48A", "#F2B530", "#F6E7C8", 92, "red brown", "barrel body, pale skins, criss-cross ropes"],
  ["pot|clay pot", "#B5623A", "#8C4527", "#F2B530", "#D98E62", 80, "brown red orange", "round belly, narrow neck, wide rim"],
  ["kite", "#E4483B", "#F7B538", "#3F7FD6", "#FFF8EA", 90, "red", "diamond with cross spars and a ribbon tail"],
  ["umbrella", "#D9456F", "#8A2C49", "#F2B530", "#FBD3DF", 150, "pink red", "wide scalloped canopy, long hooked handle"],
  ["tree|mango tree|banyan tree", "#4C9A57", "#7A4F2B", "#2F6E3D", "#A8D38D", 250, "green brown", "thick brown trunk (secondary), broad leafy crown (primary)"],
  ["flower", "#EC7BA6", "#F4C430", "#4C9A57", "#FFE3EE", 62, "pink", "round petals, yellow centre, green stem"],
];

const toSpecies = (alive: boolean) => ([names, primary, secondary, accent, light, size, natural, features]: Row): Species => {
  const aliases = names.split("|");
  return { name: aliases[0], aliases, colors: { primary, secondary, accent, light }, size, natural: natural.split(" "), features, alive };
};
export const SPECIES: Species[] = [...ANIMALS.map(toSpecies(true)), ...THINGS.map(toSpecies(false))];

/** Words the listener may use to ask for an unusual colour. */
export const COLOR_WORDS: Record<string, string> = {
  red: "#D84A3A", orange: "#F08A2C", yellow: "#F4C430", golden: "#EDB62B", gold: "#EDB62B", green: "#4C9A57",
  turquoise: "#2BB3B1", teal: "#1F8A8C", blue: "#3F7FD6", purple: "#8A5CC2", violet: "#8A5CC2", pink: "#EC7BA6",
  white: "#F6F3EC", black: "#34303B", brown: "#8A5A36", grey: "#9AA0A8", gray: "#9AA0A8", silver: "#C4CCD6",
};

const clean = (s: string) => ` ${s.toLowerCase().replace(/[^a-z]+/g, " ").trim()} `;
/** Names that end like an animal but are something else. */
const NOT_THAT = ["sea lion", "hot dog", "prairie dog", "guinea pig", "oil drum", "computer mouse", "crystal ball", "toy"];
const YOUNG = /\b(baby|little|young|tiny|cub|calf|foal)\b/;

/** Matched on the head noun, so "golden crow" is a crow and "dog house" is not a dog. */
export function findSpecies(nameEn: string): Species | null {
  let name = clean(nameEn).trim();
  if (NOT_THAT.some((n) => ` ${name} `.includes(` ${n} `))) return null;
  name = name.replace(/ (cub|calf|foal|king|queen|baby)$/, "");
  let best: Species | null = null;
  let length = 0;
  for (const s of SPECIES) {
    for (const a of s.aliases) {
      if (a.length > length && [a, `${a}s`, `${a}es`].some((w) => name === w || name.endsWith(` ${w}`))) {
        best = s;
        length = a.length;
      }
    }
  }
  return best;
}

export interface Subject {
  nameEn: string;
  descriptionEn?: string;
  /** Set by the planner only when the idea itself gives a colour. */
  color?: string;
}

/**
 * A colour the listener deliberately asked for ("a blue elephant", "a golden
 * crow"), or null when the subject should look as it does in life.
 */
export function unusualColor(subject: Subject, idea = ""): string | null {
  const species = findSpecies(subject.nameEn);
  const colours = Object.keys(COLOR_WORDS).join("|");
  const names = species ? species.aliases : [clean(subject.nameEn).trim()].filter(Boolean);
  if (!names.length) return null;
  const who = `(?:${names.join("|")})s?`;
  const before = new RegExp(` (${colours})(?: coloured| colored)? (?:(?:baby|little|big|young|old|giant|tiny|small) ){0,2}${who} `);
  const after = new RegExp(` ${who} (?:(?:who|that|which) )?(?:is|was|turns|turned|became) (${colours}) `);
  const found = [
    clean(subject.color ?? "").match(new RegExp(` (${colours}) `))?.[1],
    ...[idea, subject.nameEn, subject.descriptionEn ?? ""].map((t) => clean(t).match(before)?.[1]),
    clean(idea).match(after)?.[1],
  ].filter((w): w is string => Boolean(w));
  return found.find((w) => !species?.natural.includes(w)) ?? null;
}

const HEX = /^#[0-9a-f]{6}$/i;
function darker(hex: string, k = 0.28): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.round(((n >> s) & 255) * (1 - k)).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/**
 * This subject's own colours, replacing the story palette for it alone.
 * Requested colour beats the guide, the guide beats the model, and anything
 * still unsaid falls through to the story palette.
 */
export function subjectColors(subject: Subject, idea = "", fromModel?: unknown): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  const given = (fromModel ?? {}) as Record<string, unknown>;
  for (const k of ["primary", "secondary", "accent", "light"]) {
    const v = given[k];
    if (typeof v === "string" && HEX.test(v)) out[k] = v;
  }
  Object.assign(out, findSpecies(subject.nameEn)?.colors);
  const asked = unusualColor(subject, idea);
  if (asked) Object.assign(out, { primary: COLOR_WORDS[asked], secondary: darker(COLOR_WORDS[asked]) });
  // Story palettes can have green "ground": keep earth and sky the same on every subject.
  return Object.keys(out).length ? { ...out, ground: "#9A6B43", sky: "#BFE3F2" } : undefined;
}

/** Height on stage for a known species or object, or null to keep the planner's size. */
export function speciesHeight(subject: Subject & { hero?: boolean }): number | null {
  const s = findSpecies(subject.nameEn);
  if (!s) return null;
  const young = YOUNG.test(subject.nameEn.toLowerCase()) ? 0.65 : 1;
  const h = Math.round(s.size * young);
  // A very small lead would hide behind the caption.
  return subject.hero && s.alive ? Math.max(96, h) : h;
}

/** A few words that set one cast member apart, for the drawing request. */
export function lookOf(subject: Subject, idea = ""): string {
  const s = findSpecies(subject.nameEn);
  const asked = unusualColor(subject, idea);
  const body = s ? s.features : (subject.descriptionEn ?? "");
  return `${subject.nameEn}${asked ? ` (${asked})` : ""}: ${body.slice(0, 150)}`;
}

/**
 * What is said about one subject when it is drawn: its real colours and
 * features, any requested colour, and who else it must not look like.
 */
export function drawingBrief(subject: Subject, others: Subject[], idea = ""): string {
  const s = findSpecies(subject.nameEn);
  const asked = unusualColor(subject, idea);
  const cast = others.filter((o) => o.nameEn.trim().toLowerCase() !== subject.nameEn.trim().toLowerCase()).slice(0, 5);
  return [
    s ? `\nTrue to life: ${s.features}.` : "\nGive it its own natural, true-to-life colours.",
    asked ? `\nThe listener asked for an unusual colour: it is ${asked.toUpperCase()}. Keep its real shape and features.` : "",
    cast.length
      ? `\nAlso in this story: ${cast.map((o) => lookOf(o, idea)).join(" | ")}. Your drawing must differ unmistakably from each of them in colour, body plan, silhouette, ears, tail, limbs and face.`
      : "",
  ].join("");
}

/* ---------- the drawing request, shared by the app and the bake-off ---------- */

export interface Drawable extends Subject {
  kind: string;
  descriptionEn: string;
  confusablesEn: string[];
}

/** The user turn. `others` is the rest of a creative story's cast; leave it out for a drill. */
export function drawingRequest(e: Drawable, others?: Subject[], idea = ""): string {
  return `Request: ${e.nameEn}. ${e.descriptionEn}. It must not be mistaken for: ${e.confusablesEn.slice(0, 4).join(", ")}. ${e.kind === "creature" ? "It is a living creature: give a face." : "It is an object: face is null."}${others ? drawingBrief(e, others, idea) : ""}`;
}

/** The creative-story system prompt: colour and body-plan rules, then three unlike animals and an object. */
export function subjectSystem(prompt: { rules: string; subjectRules: string; objectExample: string }, backups: Record<string, object>): string {
  const example = (id: string) => `Request: a ${id}\n${JSON.stringify({ ...backups[id], colors: findSpecies(id)!.colors })}\n`;
  return `${prompt.rules}${prompt.subjectRules}\nEXAMPLES\n${["lion", "monkey", "crow"].map(example).join("")}${prompt.objectExample}`;
}

/** The drawing schema plus the subject's four colours. */
export function subjectSchema(schema: { required: string[]; properties: object }): Record<string, unknown> {
  const hex = { type: "string" };
  const keys = ["primary", "secondary", "accent", "light"];
  return {
    ...schema,
    required: [...schema.required, "colors"],
    properties: { ...schema.properties, colors: { type: "object", additionalProperties: false, required: keys, properties: Object.fromEntries(keys.map((k) => [k, hex])) } },
  };
}
