/** Export the actual Trivia question bank (no answers) for the offline narration build. */
import { createServer } from "../apps/web/node_modules/vite/dist/node/index.js";

const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true },
});
try {
  const { triviaClues, getTriviaQuestion } = await server.ssrLoadModule(
    "/apps/web/src/places/triviaClues.ts",
  );
  const { triviaCategories, mixedTriviaId } = await server.ssrLoadModule(
    "/apps/web/src/places/triviaCategories.ts",
  );
  const mixed = triviaCategories.find(({ id }) => id === mixedTriviaId);
  const lines = new Set([
    ...Object.values(triviaClues),
    ...mixed.ids.map((id) => getTriviaQuestion(mixedTriviaId, id)),
  ]);
  console.log(JSON.stringify([...lines].sort()));
} finally {
  await server.close();
}
