import { PLACES } from "./world";

export type Line = { speaker: string; text: string };

export type Mission = {
  id: string;
  title: string;
  objective: string;
  type: "reach" | "collect" | "eliminate";
  target?: { x: number; z: number };
  pickups?: { x: number; z: number }[];
  enemyCount?: number;
  reward: number;
  intro: Line[];
  outro: Line[];
};

// Placeholder story — replace these lines with your own script.
export const MISSIONS: Mission[] = [
  {
    id: "homecoming",
    title: "Homecoming",
    objective: "Go to Uncle Ravi's Garage",
    type: "reach",
    target: PLACES.garage,
    reward: 500,
    intro: [
      { speaker: "Narrator", text: "Aurora Island. Five years after he left, Keshav steps off the ferry." },
      { speaker: "Keshav", text: "Same old city... but it feels different. Too quiet." },
      { speaker: "Uncle Ravi (phone)", text: "Keshav, beta! Come to the garage. Things have changed here. I need you." },
    ],
    outro: [
      { speaker: "Uncle Ravi", text: "Look at you, all grown up! Listen... the Kaala gang runs these streets now." },
      { speaker: "Uncle Ravi", text: "They took my savings as 'protection money'. Three bags of it, hidden around the market." },
      { speaker: "Keshav", text: "Then I'll bring it back. Every rupee." },
    ],
  },
  {
    id: "debt",
    title: "Market Money",
    objective: "Recover 3 cash bags in the market",
    type: "collect",
    pickups: PLACES.market,
    reward: 1500,
    intro: [{ speaker: "Uncle Ravi", text: "The bags are near the market crossings. Follow the green lights on your map." }],
    outro: [
      { speaker: "Keshav", text: "Got it all. Kaala won't be happy." },
      { speaker: "Uncle Ravi (phone)", text: "They're gathering at the harbor. Be careful — take what you need from my weapon locker." },
    ],
  },
  {
    id: "harbor",
    title: "Harbor Rats",
    objective: "Take down the Kaala gang at the harbor",
    type: "eliminate",
    target: PLACES.harbor,
    enemyCount: 5,
    reward: 3000,
    intro: [
      { speaker: "Keshav", text: "Open the weapon wheel when you need firepower. Time to end this." },
    ],
    outro: [
      { speaker: "Kaala Thug", text: "Argh... the boss... is up at the North Radar on Aurora Peak..." },
      { speaker: "Keshav", text: "Then that's where I'm going." },
    ],
  },
  {
    id: "peak",
    title: "Aurora Peak",
    objective: "Climb Aurora Peak to the radar tower",
    type: "reach",
    target: PLACES.peak,
    reward: 5000,
    intro: [{ speaker: "Narrator", text: "The snowy peak in the north. Follow the marker into the mountains." }],
    outro: [
      { speaker: "Keshav", text: "The whole island from up here... Aurora City, the desert, the sea." },
      { speaker: "Narrator", text: "Chapter 1 complete. The island is yours to explore. More of Keshav's story is coming soon." },
    ],
  },
];
