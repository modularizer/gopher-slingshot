/** A distinct, centered choice screen after the last lesson or the end of the video. */
import { useEffect, useId, useRef } from "react";
import "./GuideFinish.css";

export function GuideFinish({
  finished,
  doneLabel,
  onDone,
  onFaq,
  onOther,
}: {
  finished: "guide" | "video";
  doneLabel: string;
  onDone: () => void;
  onFaq: () => void;
  onOther: () => void;
}): React.JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className="guide-lesson guide-finish" aria-labelledby={id}>
      <h2 id={id} ref={heading} tabIndex={-1}>
        Ready to play?
      </h2>
      <div className="guide-finish-options">
        <button type="button" className="secondary" onClick={onFaq}>
          FAQ
        </button>
        <button type="button" className="secondary" onClick={onOther}>
          {finished === "video" ? "Read the guide" : "Watch the video"}
        </button>
      </div>
      <button className="guide-finish-play" type="button" onClick={onDone}>
        {doneLabel}
      </button>
    </section>
  );
}
