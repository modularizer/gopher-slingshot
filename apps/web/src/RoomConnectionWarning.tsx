/** A lobby warning that reveals details without taking up a row. */
import "./roomConnectionWarning.css";

export function RoomConnectionWarning({
  visible = true,
  message,
  onRetry,
}: {
  visible?: boolean;
  message: string;
  onRetry: () => void;
}) {
  if (!visible) return null;
  return (
    <details className="room-connection-warning">
      <summary aria-label="Connection error" title="Connection error">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M10.4 4.7 3 18a1.7 1.7 0 0 0 1.5 2.5h15A1.7 1.7 0 0 0 21 18L13.6 4.7a1.8 1.8 0 0 0-3.2 0Z" />
          <path d="M12 9v4.6m0 2.7v1" strokeLinecap="round" />
        </svg>
      </summary>
      <span className="room-status-quiet" role="status">
        {message}
      </span>
      <div className="room-connection-warning-card">
        <strong>Connection trouble</strong>
        <p>{message}</p>
        <button className="secondary" type="button" onClick={onRetry}>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M20 7v5h-5M4 17v-5h5m10.5 0a7.5 7.5 0 0 0-13-4.9m-2 4.9a7.5 7.5 0 0 0 13 4.9" />
          </svg>
          Retry connection
        </button>
      </div>
    </details>
  );
}
