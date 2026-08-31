import type { ChangeEvent, KeyboardEvent } from "react";
import { SparkIcon } from "../icons/SparkIcons";

interface SearchBarProps {
  placeholder?: string;
  value?: string;
  onChange?: (value: string) => void;
  onSubmit?: (value: string) => void;
  onMicPress?: () => void;
  showMic?: boolean;
  autoFocus?: boolean;
}

export function SearchBar({
  placeholder = "Search…",
  value = "",
  onChange,
  onSubmit,
  onMicPress,
  showMic = true,
  autoFocus = false,
}: SearchBarProps) {
  return (
    <div
      style={{
        display:      "flex",
        alignItems:   "center",
        gap:          10,
        height:       44,
        paddingLeft:  14,
        paddingRight: showMic ? 6 : 14,
        borderRadius: "var(--spark-r-md)",
        background:   "var(--spark-surface-raised)",
        border:       "1px solid var(--spark-border)",
        transition:   "border-color 150ms var(--spark-ease)",
      }}
      onFocusCapture={(e) => {
        (e.currentTarget as HTMLElement).style.borderColor = "var(--spark-border-focus)";
      }}
      onBlurCapture={(e) => {
        (e.currentTarget as HTMLElement).style.borderColor = "var(--spark-border)";
      }}
    >
      {/* Search icon — 16×16 flex wrapper so SVG sits on vertical midline */}
      <span style={{
        display:        "flex",
        alignItems:     "center",
        justifyContent: "center",
        flexShrink:     0,
        width:          16,
        height:         16,
      }}>
        <SparkIcon.Search size={16} color="var(--spark-text-tertiary)" />
      </span>

      <input
        type="text"
        value={value}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange?.(e.target.value)}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === "Enter") onSubmit?.(value);
        }}
        placeholder={placeholder}
        autoFocus={autoFocus}
        style={{
          flex:       1,
          background: "transparent",
          border:     "none",
          outline:    "none",
          color:      "var(--spark-text-primary)",
          fontSize:   13,
          fontFamily: "var(--spark-font-body)",
        }}
      />

      {showMic && (
        <button
          type="button"
          onClick={onMicPress}
          aria-label="Voice search"
          style={{
            display:        "flex",
            alignItems:     "center",
            justifyContent: "center",
            width:          32,
            height:         32,
            borderRadius:   "50%",
            background:     "var(--spark-accent-muted)",
            border:         "1px solid rgba(91,147,255,0.2)",
            color:          "var(--spark-accent)",
            cursor:         "pointer",
            flexShrink:     0,
            transition:     "transform 130ms var(--spark-ease)",
          }}
          onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(0.9)"; }}
          onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
        >
          <SparkIcon.Mic size={13} color="var(--spark-accent)" />
        </button>
      )}
    </div>
  );
}
