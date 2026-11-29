import {
  BookMarked,
  BookOpen,
  Calculator,
  Code,
  Dumbbell,
  FlaskConical,
  Globe,
  Microscope,
  Music,
  Palette,
  type LucideIcon,
} from "lucide-react";

/** Best-guess icon for a subject from its name/category. */
export function subjectIcon(name: string, category = ""): LucideIcon {
  const key = `${name} ${category}`.toLowerCase();
  if (key.includes("math")) return Calculator;
  if (key.includes("chem") || key.includes("lab")) return FlaskConical;
  if (key.includes("science") || key.includes("bio") || key.includes("phys")) return Microscope;
  if (key.includes("english") || key.includes("lit")) return BookOpen;
  if (key.includes("history") || key.includes("geo")) return Globe;
  if (key.includes("music")) return Music;
  if (key.includes("art") || key.includes("creative")) return Palette;
  if (key.includes("sport") || /\bpe\b/.test(key)) return Dumbbell;
  if (key.includes("tech") || key.includes("comput")) return Code;
  return BookMarked;
}

// Brand-adjacent gradients so a grid of subjects reads as one family.
const HUES = [
  "from-[#4F61E8] to-[#7b8af5]",
  "from-[#7c3aed] to-[#a78bfa]",
  "from-[#0ea5e9] to-[#67c6f5]",
  "from-[#db2777] to-[#f472b6]",
  "from-[#059669] to-[#34d399]",
  "from-[#d97706] to-[#fbbf24]",
];

/** Stable gradient classes for a subject id (same subject → same colour everywhere). */
export function subjectHue(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = id.charCodeAt(i) + ((h << 5) - h);
  return HUES[Math.abs(h) % HUES.length];
}
