/** Desktop-only links that sit outside the game and room controls. */
import { RoomNavigationLink } from "./roomNavigation";
import { BuildVersion } from "./BuildVersion";
import "./desktopCorners.css";

export function DesktopCorners({ home }: { home: string }): React.JSX.Element {
  return (
    <nav className="desktop-corners" aria-label="Gopher Slingshot links">
      <RoomNavigationLink className="desktop-logo" href={home} aria-label="Gopher Slingshot home">
        <img src={home + "favicon.svg"} alt="" width="68" height="68" />
      </RoomNavigationLink>
      <div className="desktop-corner-foot">
        <BuildVersion compact />
        <a
          className="desktop-github"
          href="https://github.com/modularizer/gopher-slingshot"
          aria-label="Gopher Slingshot on GitHub"
          title="GitHub project"
        >
          <svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 .297a12 12 0 0 0-3.794 23.39c.6.111.82-.26.82-.577v-2.24c-3.338.725-4.043-1.416-4.043-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.73.083-.73 1.205.084 1.84 1.236 1.84 1.236 1.07 1.834 2.807 1.304 3.492.997.108-.776.419-1.305.762-1.605-2.665-.304-5.466-1.334-5.466-5.931 0-1.31.469-2.38 1.235-3.22-.124-.303-.535-1.523.117-3.176 0 0 1.008-.322 3.302 1.23a11.49 11.49 0 0 1 6.01 0c2.292-1.552 3.298-1.23 3.298-1.23.653 1.653.242 2.873.118 3.176.768.84 1.233 1.91 1.233 3.22 0 4.609-2.807 5.624-5.479 5.921.43.373.823 1.104.823 2.226v3.299c0 .32.216.694.825.576A12 12 0 0 0 12 .297Z" />
          </svg>
        </a>
      </div>
    </nav>
  );
}
