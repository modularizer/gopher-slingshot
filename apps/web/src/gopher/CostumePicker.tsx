/** Shared, local-only costume preference for room scenes. */
import { createContext, useContext, useState, type ReactNode } from "react";
import { classic, costumes } from "./costumes";
import { canUseCharacter } from "./specialCharacters";
import { TurntableButton } from "./TurntableButton";

export const WardrobeRoomCharacter = createContext<string | undefined>(undefined);

const key = "gopher-costume";
const Costume = createContext<{ id: string; setId: (id: string) => void }>({
  id: classic,
  setId: () => undefined,
});
function savedCostume(): string {
  try {
    const saved = localStorage.getItem(key);
    return (
      costumes.find((option) => option.id === saved && canUseCharacter(option.id))?.id ?? classic
    );
  } catch {
    return classic;
  }
}
export function CostumeProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [id, setId] = useState(savedCostume);
  function choose(next: string): void {
    if (!costumes.some((option) => option.id === next) || !canUseCharacter(next)) return;
    setId(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // Browsers that disable persistence can still change outfits this session.
    }
  }
  return <Costume.Provider value={{ id, setId: choose }}>{children}</Costume.Provider>;
}
export function useCostume(): string {
  return useContext(Costume).id;
}
export function CostumePicker(): React.JSX.Element {
  const { id, setId } = useContext(Costume);
  return (
    <div className="costume-picker">
      <TurntableButton value={id} onChoose={setId} />
    </div>
  );
}
export function useCostumeChoice(): { id: string; setId: (id: string) => void } {
  return useContext(Costume);
}
