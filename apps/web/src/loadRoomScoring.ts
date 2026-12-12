/** Load the shot planner only when a real launch is requested. */
export async function loadRoomScoring(onError: (message: string) => void) {
  try {
    return (await import("./roomScoring")).sendScoredShot;
  } catch (error) {
    console.warn("Shot scoring unavailable", error);
    onError("Couldn't load shot scoring. Try firing again.");
    return () => false;
  }
}
