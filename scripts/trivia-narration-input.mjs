/** Export the actual Trivia question or answer bank for the offline narration build. */
import { createServer } from "../apps/web/node_modules/vite/dist/node/index.js";

const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true },
});
try {
  async function answers() {
    const { placeById } = await server.ssrLoadModule("/apps/web/src/locations.ts");
    const { triviaAnswerNarration } = await server.ssrLoadModule(
      "/apps/web/src/triviaAnswerDetails.ts",
    );
    const { default: facts } = await server.ssrLoadModule(
      "/apps/web/src/places/triviaAnswerFacts.json",
    );
    return Object.keys(facts).map((id) => {
      const place = placeById(id);
      if (!place) throw Error(`Missing Trivia target: ${id}`);
      return triviaAnswerNarration(place);
    });
  }
  async function questions() {
    const { triviaClues, getTriviaQuestion } = await server.ssrLoadModule(
      "/apps/web/src/places/triviaClues.ts",
    );
    const { triviaCategories, mixedTriviaId } = await server.ssrLoadModule(
      "/apps/web/src/places/triviaCategories.ts",
    );
    const mixed = triviaCategories.find(({ id }) => id === mixedTriviaId);
    return [
      ...Object.values(triviaClues),
      ...mixed.ids.map((id) => getTriviaQuestion(mixedTriviaId, id)),
    ];
  }
  const lines = new Set(await (process.argv.includes("--answers") ? answers() : questions()));
  console.log(JSON.stringify([...lines].sort()));
} finally {
  await server.close();
}
