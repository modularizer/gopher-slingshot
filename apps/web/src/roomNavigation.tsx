/** Same-document links preserve warmed models and the guide as players enter rooms. */
import { createContext, useContext, type ComponentProps, type MouseEvent } from "react";

export const RoomNavigation = createContext<(address: string, create?: boolean) => void>(
  (address) => {
    location.assign(address);
  },
);

export function useRoomNavigation(): (address: string, create?: boolean) => void {
  return useContext(RoomNavigation);
}

function plainClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return !(event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
}

export function RoomNavigationLink({
  href,
  ...props
}: Omit<ComponentProps<"a">, "onClick"> & { href: string }): React.JSX.Element {
  const navigate = useRoomNavigation();
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        if (!plainClick(event)) return;
        event.preventDefault();
        navigate(href);
      }}
    />
  );
}
