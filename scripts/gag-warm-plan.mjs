/** Select a small offline starter set from hashed gag bundles, not preview videos. */
export function gagWarmPlan(files) {
  const scripts = files.filter((name) => /^assets\/gag-optional-[^/]+\.js$/.test(name)).sort();
  const lobbyPriority = (name) =>
    /-lobby-(stampede|pit-stop)-/.test(name)
      ? 0
      : /^assets\/gag-optional-lobby-[\w-]{8}\.js$/.test(name)
        ? 2
        : 1;
  const lobby = scripts
    .filter((name) => name.startsWith("assets/gag-optional-lobby-"))
    .sort((a, b) => lobbyPriority(a) - lobbyPriority(b));
  const flight = [
    ...scripts.filter((name) => name.startsWith("assets/gag-optional-flight-")),
    ...scripts.filter((name) => name.startsWith("assets/gag-optional-apex-")),
  ];
  const tunnel = scripts.filter((name) => /gag-optional-dig-(work-crew|wrong-turn)-/.test(name));
  const starter = [...lobby.slice(0, 2), ...flight.slice(0, 2), ...tunnel.slice(0, 2)];
  const extras = [...flight.slice(2), ...lobby.slice(2)].slice(0, Math.max(0, 6 - starter.length));
  return { starter, extras };
}
