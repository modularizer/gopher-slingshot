/** Local launch diorama preference shared by aiming and the shot's replay. */
import { createContext, useContext, useState, type ReactNode } from "react";
import { defaultLaunchScene, launchScene, type LaunchSceneId } from "./launchScenes";

const key = "gopher-launch-scene";
const ScenePreference = createContext<{
  id: LaunchSceneId;
  choose: (id: LaunchSceneId) => void;
}>({ id: defaultLaunchScene, choose: () => undefined });

function saved(): LaunchSceneId {
  try {
    return launchScene(localStorage.getItem(key));
  } catch {
    return defaultLaunchScene;
  }
}

export function LaunchSceneProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [id, setId] = useState(saved);
  function choose(next: LaunchSceneId): void {
    setId(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // Environments with disabled persistence can still switch during this session.
    }
  }
  return <ScenePreference.Provider value={{ id, choose }}>{children}</ScenePreference.Provider>;
}

export function useLaunchScene(): LaunchSceneId {
  return useContext(ScenePreference).id;
}
