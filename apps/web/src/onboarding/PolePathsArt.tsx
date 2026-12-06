/** The rendered tutorial globes: meridians beside latitude rings, with the equator highlighted. */
import type { Hemisphere } from "./guideHemisphere";

export function PolePathsArt({ hemisphere }: { hemisphere: Hemisphere }): React.JSX.Element {
  const pole = hemisphere === "south" ? "South Pole" : "North Pole";
  return (
    <img
      src={`${import.meta.env.BASE_URL}guide/globe-paths-${hemisphere}.webp`}
      width={480}
      height={252}
      alt={`North–south meridians meet at both poles. The east–west latitude ring circles the ${pole}, and the equator is marked in gold.`}
    />
  );
}
