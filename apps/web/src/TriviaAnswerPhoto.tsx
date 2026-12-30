/** Photo evidence is mounted only when the trivia answer is revealed. */
import { useEffect, useState, type CSSProperties } from "react";
import {
  loadTriviaAnswerPhoto,
  triviaAnswerPhoto,
  type TriviaAnswerPhoto,
} from "./triviaPhotoCatalog";

export function TriviaAnswerPhoto({
  id,
  name,
}: {
  id: string;
  name: string;
}): React.JSX.Element | null {
  const photo = triviaAnswerPhoto(id);
  const [loaded, setLoaded] = useState<{ photo: TriviaAnswerPhoto; url: string }>();
  useEffect(() => {
    if (!photo) return;
    const controller = new AbortController();
    let url: string | undefined;
    void loadTriviaAnswerPhoto(photo, controller.signal).then(
      (blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setLoaded({ photo, url });
      },
      () => {
        // The target globe remains the complete offline fallback.
      },
    );
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo]);
  if (!photo || loaded?.photo !== photo) return null;
  return (
    <figure
      className="trivia-answer-photo"
      style={{ "--trivia-photo": `url("${loaded.url}")` } as CSSProperties}
    >
      <img
        src={loaded.url}
        alt={name}
        onError={() => {
          setLoaded(undefined);
        }}
      />
      <figcaption>
        <a
          className="trivia-photo-author"
          href={photo.source}
          target="_blank"
          rel="noopener noreferrer"
          title={photo.title + " · " + photo.author}
          aria-label={"Photo credit: " + photo.author + ", " + photo.license}
        >
          {photo.author}
        </a>
        <span aria-hidden="true"> · </span>
        {photo.licenseUrl ? (
          <a
            className="trivia-photo-license"
            href={photo.licenseUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {photo.license}
          </a>
        ) : (
          <span>{photo.license}</span>
        )}
      </figcaption>
    </figure>
  );
}
