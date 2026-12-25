/** A short original book used by the tests, with the material a model would extract from it. */
const hive = `A honeybee colony is a crowded city built from wax. At its heart lives a single queen, the only female that lays fertile eggs, and in early summer she may lay more than a thousand in a day. Around her work tens of thousands of sterile sisters, the workers, who do almost every job the colony needs. The males are called drones, and a drone has only one purpose, which is to mate with a queen from another hive.

The city itself is made of comb, a sheet of six-sided cells. Each hexagon shares its walls with its neighbours, so the bees store the most honey with the least wax. Some cells hold food. Others hold brood, the name beekeepers give to the eggs, larvae and pupae growing in the warm centre of the nest.

Every worker begins the same way. First the queen places an egg in an empty cell. After three days the egg hatches into a larva, a white grub that does nothing but eat. Nurse bees feed the larva for about six days. Then workers seal the cell with a wax lid, and the larva becomes a pupa. Twelve days later an adult bee chews through the lid and crawls out.

A worker's age decides her job. For the first days she is a cleaner, polishing cells for the next egg. Soon she becomes a nurse and feeds the young with royal jelly, a rich food made in glands in her head. Later she turns builder and shapes new comb from flakes of wax. Next she may stand at the entrance as a guard, checking the scent of every arrival. Only in her last weeks does she leave the nest as a forager.

Temperature matters as much as food. The brood must stay close to thirty-five degrees. On cold nights bees shiver their flight muscles to make heat, and on hot days they fan their wings and spread water to cool the nest. In winter the colony gathers into a tight cluster and lives on its stored honey until spring.`;

const dance = `When a forager finds a rich patch of flowers, she does not keep the news to herself. She flies home, walks onto the vertical comb in the dark hive and begins to dance. The biologist Karl von Frisch spent decades working out what the movements mean, and he shared a Nobel Prize for the answer in 1973.

If the flowers are close, the bee performs a round dance, running in small circles. It tells her sisters that food is near but gives little detail about where. If the flowers are far away, she switches to the waggle dance. She runs straight ahead while shaking her body from side to side, circles back to the start, and then repeats the run again and again.

The straight run carries two messages. Its length tells the distance, because a longer waggle means a longer flight. Its angle tells the direction. On the comb, straight up stands for the position of the sun. A run tilted sixty degrees to the right of vertical means that the food lies sixty degrees to the right of the sun. The dancer uses gravity in the dark as a stand-in for sunlight outside.

A dance unfolds in a set order. First the scout returns with a full load of nectar. Next she offers a taste to the bees around her. Then she performs the waggle run on the comb. Her followers crowd close and touch her with their antennae. Finally the recruits fly out and search for the same scent.

Scent helps at the last step. Grains of pollen on the dancer and the smell of the nectar tell recruits which flower to look for once they arrive. The dance brings them to the right field, and the perfume leads them to the right blossom.

The code is not perfect. Because the sun moves across the sky, a dancer that stays inside for a long time must slowly shift her angle to keep the signal true. Remarkably, bees do this even when they cannot see the sun at all, using an internal clock.`;

export const bookText = `The Bee Year\n\nChapter 1: Inside the Hive\n\n${hive}\n\nChapter 2: The Waggle Dance\n\n${dance}\n`;

type Line = [text: string, word: string, truth?: string];
type Row = [word: string, definition: string, hint: string];
const packs = {
  hive: {
    text: hive,
    summary: "A honeybee colony is run by one queen and thousands of workers. Workers grow from egg to adult in sealed wax cells and change jobs as they age. The colony keeps its young warm all year.",
    terms: [
      ["QUEEN", "The only female that lays fertile eggs", "She may lay a thousand eggs in a day"],
      ["DRONE", "A male bee whose only purpose is to mate", "He does no work in the nest"],
      ["BROOD", "The eggs, larvae and pupae growing in the nest", "It is kept near thirty-five degrees"],
      ["LARVA", "A white grub that does nothing but eat", "It hatches after three days"],
      ["HONEY", "The food a colony stores for winter", "It fills many of the wax cells"],
      ["NURSE", "A young worker that feeds the grubs", "She makes royal jelly"],
      ["GUARD", "A worker that checks arrivals at the entrance", "She smells every visitor"],
      ["COLONY", "The whole community of bees living together", "A crowded city built from wax"],
      ["HEXAGON", "The six-sided shape of each cell", "It shares its walls with neighbours"],
      ["BUILDER", "A worker that shapes new comb", "She works with flakes of wax"],
      ["FORAGER", "A worker that leaves the nest to gather food", "It is the last job of a worker's life"],
      ["CLUSTER", "The tight group bees form in winter", "It keeps the bees warm"],
      ["CLEANER", "A worker's first job, polishing cells", "She prepares cells for the next egg"],
      ["ENTRANCE", "The place where arrivals are checked", "The way into the nest"],
      ["MUSCLES", "The body parts bees shiver to make heat", "They also power flight"],
      ["WINTER", "The season when bees live on stored food", "It ends in spring"],
      ["GLANDS", "The organs in the head that make royal jelly", "Nurses rely on them"],
      ["SUMMER", "The season when the most eggs are laid", "The busiest time for the queen"],
    ] as Row[],
    sequence: { title: "How an egg becomes an adult worker", items: ["The queen places an egg in an empty cell", "The egg hatches into a larva", "Nurse bees feed the larva", "Workers seal the cell with a wax lid", "An adult bee chews through the lid"], quote: "First the queen places an egg in an empty cell" },
    groups: [
      ["Jobs a worker does", ["cleaner", "nurse", "builder", "guard"]],
      ["Stages and names of the young", ["egg", "larva", "pupa", "brood"]],
      ["Found in the comb's structure", ["wax", "hexagon", "walls", "cells"]],
      ["Keeping the nest at the right heat", ["shiver", "fan", "water", "cluster"]],
    ] as [string, string[]][],
    rap: [
      ["A crowded city, the busiest you've seen", "a thousand eggs a day are laid by the", "QUEEN"],
      ["Thirty-five degrees sets the right kind of mood", "warm in the centre they are growing the", "BROOD"],
      ["The winter is long and the days are not sunny", "the colony lives on its stores of", "HONEY"],
      ["He does no work and he lives on a loan", "a male with one purpose is known as a", "DRONE"],
    ] as [string, string, string][],
    hinglish: { QUEEN: ["Poore hive mein sirf yeh ek female fertile eggs deti hai. Bolo kaun?", "rani", "rani makkhi"], HONEY: ["Winter mein colony isi meethi cheez par zinda rehti hai. Kya hai yeh?", "shahad", "madhu"] } as Record<string, string[]>,
    story: [
      ["In a city of wax, where thousands reside", "crowded city"],
      ["One queen lays the eggs, with her daughters beside", "single queen"],
      ["The drones do the building, from morning till night", "mate with a queen", "Drones have only one purpose, to mate. Workers build the comb"],
      ["Each cell has six sides, and the walls are shared tight", "hexagon"],
      ["In three days the egg becomes larva, all white", "After three days"],
      ["The brood must be kept at fifteen degrees", "thirty-five degrees", "The brood is kept close to thirty-five degrees"],
      ["A guard at the entrance smells all who come near", "scent of every arrival"],
      ["They shiver their muscles when cold nights are here", "shiver their flight muscles"],
      ["And the youngest of workers fly out for the food", "last weeks", "Foraging is a worker's last job, not her first"],
    ] as Line[],
  },
  dance: {
    text: dance,
    summary: "Foragers tell the colony about food by dancing on the comb. The waggle run gives distance and direction, using gravity in place of the sun. Scent then guides recruits to the right flower.",
    terms: [
      ["ANGLE", "The part of the run that tells direction", "It is measured from straight up"],
      ["SCOUT", "A bee that returns with news of food", "She starts the dance"],
      ["ROUND", "The dance used when flowers are close", "The bee runs in small circles"],
      ["SCENT", "The smell that leads recruits to a blossom", "It helps at the last step"],
      ["FIELD", "The area that the dance brings recruits to", "Perfume guides them from there"],
      ["WAGGLE", "The dance used when flowers are far away", "The body shakes from side to side"],
      ["NECTAR", "The load a returning bee brings and shares", "Bees taste it before following"],
      ["POLLEN", "Grains carried on a dancer's body", "It shows which flower to find"],
      ["GRAVITY", "The stand-in for sunlight inside the dark hive", "It tells a bee which way is up"],
      ["VERTICAL", "Straight up on the comb, standing for the sun", "The line angles are compared with"],
      ["DISTANCE", "What the length of the straight run tells", "A longer run means more of it"],
      ["DIRECTION", "What the tilt of the straight run tells", "It is given relative to the sun"],
      ["ANTENNAE", "What followers use to touch the dancer", "They work well in the dark"],
      ["RECRUITS", "Bees that fly out after watching", "They look for the same smell"],
      ["CIRCLES", "The path of the dance for nearby food", "Small loops"],
      ["FLOWERS", "What a forager is excited to have found", "They grow in rich patches"],
      ["CLOCK", "The internal sense bees use to follow the sun", "It works even without seeing the sky"],
    ] as Row[],
    sequence: { title: "How a dance recruits other bees", items: ["The scout returns with nectar", "She offers a taste to nearby bees", "She performs the waggle run", "Followers touch her with their antennae", "Recruits fly out to search"], quote: "First the scout returns with a full load of nectar" },
    groups: [
      ["What the run tells", ["distance", "direction", "length", "angle"]],
      ["Clues to the right flower", ["pollen", "smell", "perfume", "taste"]],
      ["Bees in the story", ["scout", "dancer", "followers", "recruits"]],
      ["Finding which way is up or out", ["sun", "gravity", "vertical", "clock"]],
    ] as [string, string[]][],
    rap: [
      ["Lean to the right and the message will dangle", "the way to the flowers is told by the", "ANGLE"],
      ["The hive is so dark there is no sun to see", "she runs straight up with the help of", "GRAVITY"],
      ["The field has been found but which bloom was it meant", "the last little clue is the flower's own", "SCENT"],
      ["She flew home with nectar and danced it about", "the bee with the news is the one they call", "SCOUT"],
    ] as [string, string, string][],
    hinglish: {} as Record<string, string[]>,
    story: [
      ["A forager comes home with news she must tell", "rich patch of flowers"],
      ["She dances on comb in the dark of the cell", "vertical comb"],
      ["For flowers nearby it's a round dance she'll run", "round dance"],
      ["The length of the waggle says how warm is the sun", "Its length tells the distance", "The length of the run tells the distance"],
      ["Her angle gives bearing, compared with the sun", "Its angle tells the direction"],
      ["Von Frisch won a Nobel in seventy-three", "Karl von Frisch"],
      ["The followers watch from the branch of a tree", "Her followers crowd close", "Followers crowd close and touch the dancer in the hive"],
      ["And scent leads them on to the flower at last", "which flower to look for"],
      ["But they stop when the sun can't be seen in the sky", "internal clock", "Bees keep dancing correctly using an internal clock"],
    ] as Line[],
  },
};

const sentences = (text: string) => text.replace(/\n+/g, " ").split(/(?<=\.) /);
const quoteFor = (text: string, word: string) => sentences(text).find((s) => s.toLowerCase().includes(word.toLowerCase()) && s.length < 480)!;

/** Imitates a model's reply. The first reply for each chapter includes mistakes the server must catch. */
export function respond(name: string, prompt: string, first: boolean): unknown {
  const pack = prompt.includes("Karl von Frisch") ? packs.dance : packs.hive;
  const terms = pack.terms.map(([word, definition, hint]) => ({ word, definition, hint, quote: quoteFor(pack.text, word) }));
  if (name === "concepts") {
    const bad = first ? [{ word: "ROBOT", definition: "A machine", hint: "Not in the book", quote: "Robots build the hive from steel and glass" }, { word: "COMB", definition: "The comb is comb", hint: "x", quote: terms[0].quote }] : [];
    return {
      title: "A chapter about bees", summary: pack.summary,
      concepts: terms.slice(0, 6).map((t) => ({ name: t.word.toLowerCase(), explanation: `${t.definition}.`, quote: t.quote })),
      facts: sentences(pack.text).filter((s) => s.length > 40 && s.length < 140).slice(0, 9).map((s) => ({ text: s, quote: s })),
      terms: [...bad, ...(first ? terms.slice(0, 9) : terms)],
    };
  }
  if (name === "questions") {
    const levels = ["easy", "medium", "hard", "expert"];
    const questions = terms.map((t, i) => ({
      question: `Which word fits this description: ${t.definition.toLowerCase()}?`, correct: t.word.toLowerCase(),
      distractors: [1, 2, 3].map((n) => terms[(i + n) % terms.length].word.toLowerCase()), explanation: `The chapter says: ${t.definition.toLowerCase()}.`,
      hint: t.hint, conceptNote: "Think about how the bees in this chapter share the work of the hive.", difficulty: levels[i % 4], concept: t.word.toLowerCase(), quote: t.quote,
    }));
    if (first) questions.unshift({ ...questions[0], question: "Who invented the light bulb?", quote: "Thomas Edison invented the light bulb long ago" });
    return { questions };
  }
  if (name === "pairs" || name === "connections") {
    const board = { groups: pack.groups.map(([category, words]) => ({ category, words, explanation: `All of these belong to: ${category.toLowerCase()}.` })) };
    const broken = { groups: board.groups.map((g, i) => (i ? g : { ...g, words: board.groups[1].words })) };
    return {
      pairs: terms.slice(0, 11).map((t) => ({ left: t.word.toLowerCase(), right: t.definition, kind: "Word and meaning", quote: t.quote })),
      sequences: [{ ...pack.sequence, explanation: "Each step has to happen before the next one can." }],
      connections: first ? [broken] : [board],
    };
  }
  if (name === "verses") {
    const bars = pack.rap.map(([setup, punch, word]) => ({ setup, punch, word, quote: quoteFor(pack.text, word) }));
    const leaky = bars.map((b, i) => (i > 1 ? b : { ...b, setup: `${b.setup} ${b.word.toLowerCase()}` }));
    const riddles = terms.map((t) => {
      const [hinglish, ...aliases] = pack.hinglish[t.word] ?? [`Socho aur bolo: ${t.definition.toLowerCase()}. Yeh kya hai?`];
      return { word: t.word, clue: `${t.definition}. What am I?`, hinglish, aliases, quote: t.quote };
    });
    return { raps: [{ title: "Hive Mind", bars: first ? leaky : bars }], riddles: first ? riddles.slice(0, 5) : riddles };
  }
  if (name === "stories") {
    const lines = pack.story.map(([text, near, truth]) => ({ text, lie: !!truth, truth: truth ?? "", quote: quoteFor(pack.text, near) }));
    return { stories: [{ title: "The Ballad of the Hive", lines: first ? lines.slice(0, 8) : lines }] };
  }
  if (name === "audioIssues") return { issues: [{ kind: "riddle", index: 1, reason: "two answers fit" }] };
  if (name === "issues") return { issues: [{ kind: "question", index: 0, reason: "two options fit" }] };
  if (name === "text") return { text: "Bees divide the work of the hive between them, and each role supports the rest." };
  if (name === "chapters") return { chapters: [] };
  return {};
}
