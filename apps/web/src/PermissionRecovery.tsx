/** Render just the recovery steps for the capability currently blocked. */
import { useEffect, useRef, useState } from "react";
import {
  activePermissionRecovery,
  type Capability,
  type PermissionIssue,
} from "./devicePermissionRecovery";

function CopyAddress({ address, settings }: { address: string; settings?: boolean }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (status === "manual") {
      input.current?.focus();
      input.current?.select();
    }
  }, [status]);
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(address);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  return (
    <>
      <button type="button" className="secondary" onClick={() => void copy()}>
        {settings ? "Copy settings address" : "Copy link"}
      </button>
      {status === "copied" && (
        <span role="status">
          {settings
            ? "Settings address copied. Paste it into the address bar."
            : "Link copied. Paste it into your browser."}
        </span>
      )}
      {status === "manual" && (
        <input
          type="text"
          ref={input}
          readOnly
          aria-label={settings ? "Browser settings address" : "Link to open in your browser"}
          value={address}
        />
      )}
    </>
  );
}

export function PermissionRecovery({
  capability,
  issue,
}: {
  capability: Capability;
  issue: PermissionIssue;
}) {
  const help = activePermissionRecovery(capability, issue);
  return (
    <div className="permission-recovery" aria-label={`${capability} recovery`}>
      <ol>
        {help.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {help.copyRoom && <CopyAddress address={window.location.href} />}
      {help.settingsAddress && <CopyAddress address={help.settingsAddress} settings />}
    </div>
  );
}
