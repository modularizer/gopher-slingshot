/** Choose where a launch appears to other players in public games. */
import { setLaunchPrivacy, usePublicLaunchPrivacy } from "./publicLaunchPrivacy";
import { ChoiceStrip } from "./ChoiceStrip";
import { SettingsWell } from "./SettingsWell";
import "./launchPrivacyChoices.css";

export function LaunchPrivacyChoices(): React.JSX.Element {
  const privacy = usePublicLaunchPrivacy();
  return (
    <div className="launch-privacy-choices">
      <ChoiceStrip
        label="Launch point shown in public games"
        options={[
          { id: "nearby", label: "Within 20 miles" },
          { id: "different-city", label: "Show San Francisco" },
        ]}
        value={privacy}
        onChange={setLaunchPrivacy}
      />
      <p>
        Your game sees the same score and percentage miss, in the same direction from the target.
      </p>
      <p>
        Only players in your game see the stand-in. If telemetry is on, the site admin may receive a
        region for diagnostics, chosen after shifting your location at least 20 miles. No GPS
        coordinates.
      </p>
    </div>
  );
}

export function LaunchPrivacySettings(): React.JSX.Element {
  return (
    <SettingsWell icon="pin" title="Public launch privacy">
      <LaunchPrivacyChoices />
    </SettingsWell>
  );
}
