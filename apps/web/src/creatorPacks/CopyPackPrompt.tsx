/** Copy a short, current brief with the configured authoring reference. */
import { useState } from "react";

function authoringUrl(): string {
  const template = import.meta.env.VITE_GOPHER_PACK_TEMPLATE_URL?.trim();
  if (template?.startsWith("https://")) return template;
  return "https://github.com/modularizer/gopher-pack";
}

export function creatorPrompt(reference: string): string {
  return [
    "Help me build a pack for Gopher Slingshot. Ask me what I want to add if I haven't told you yet.",
    "Start from the template or starter guide below. A pack can add gophers, outfits, gags, sounds, cities, trivia, or courses. Use a gopher-pack.json manifest and self-contained assets, not scripts. Keep changes inside the pack.",
    "Validate it and give me a .gopherpack I can import under My Gopher → Packs, plus a short preview or screenshot.",
    "Template and instructions: " + reference,
  ].join("\n\n");
}

export function CopyPackPrompt() {
  const [copy, setCopy] = useState<"idle" | "copied" | "manual">("idle");
  const text = creatorPrompt(authoringUrl());
  async function write(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopy("copied");
    } catch {
      setCopy("manual");
    }
  }
  return (
    <div className="creator-prompt">
      <button
        type="button"
        onClick={() => {
          void write();
        }}
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <rect x="8" y="8" width="12" height="12" rx="2" />
          <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
        </svg>
        {copy === "copied" ? "Prompt copied" : "Copy AI prompt"}
      </button>
      {copy === "copied" && (
        <span className="creator-screenreader" role="status">
          AI prompt copied.
        </span>
      )}
      {copy === "manual" && (
        <textarea
          aria-label="AI prompt to copy"
          readOnly
          value={text}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
        />
      )}
    </div>
  );
}
