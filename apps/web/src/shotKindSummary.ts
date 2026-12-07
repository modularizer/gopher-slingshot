/** Summarize the shots a player actually took, using the same sign rule as the game. */
type RecordedRound = { launch?: { elevationDeg: number } | undefined };

export function shotKindSummary(rounds: readonly RecordedRound[]): string {
  let digs = 0;
  let launches = 0;
  for (const { launch } of rounds) {
    if (!launch) continue;
    if (launch.elevationDeg < 0) digs++;
    else launches++;
  }
  return `${launches.toString()} ${launches === 1 ? "launch" : "launches"} · ${digs.toString()} ${digs === 1 ? "dig" : "digs"}`;
}
