export default function PostedCheck({ animate = true, label = "Posted!" }: { animate?: boolean; label?: string }) {
  return (
    <div className={`posted ${animate ? "posted-pop" : ""}`} role="status">
      <svg className={`check-anim ${animate ? "" : "static"}`} viewBox="0 0 52 52" aria-hidden="true">
        <circle cx="26" cy="26" r="24" />
        <path d="M15 27l7 7 15-16" />
      </svg>
      <span>{label}</span>
    </div>
  );
}
