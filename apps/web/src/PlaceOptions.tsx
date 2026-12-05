/** Drop-down options for a long list of places, grouped under the catalog each comes from. */
import { groupPlaces, type Place } from "./locations";

export function PlaceOptions({ places }: { places: readonly Place[] }): React.JSX.Element {
  return (
    <>
      {groupPlaces(places).map(({ name, places: group }) => (
        <optgroup key={name} label={name}>
          {group.map(({ id, name: place, locale }) => (
            <option key={id} value={id}>
              {locale ? `${place}, ${locale}` : place}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}
