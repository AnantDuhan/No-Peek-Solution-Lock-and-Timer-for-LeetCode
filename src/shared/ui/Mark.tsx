import { APP_NAME } from "../brand";

/** The No Peek wordmark: the name on a strip of tape. */
export default function Mark({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <span
      className={`tape inline-block -rotate-3 font-display font-extrabold tracking-[.02em] ${
        size === "lg" ? "px-5 pt-1.5 pb-1 text-2xl" : "px-4 pt-1 pb-0.5 text-lg"
      }`}
    >
      {APP_NAME}
    </span>
  );
}
