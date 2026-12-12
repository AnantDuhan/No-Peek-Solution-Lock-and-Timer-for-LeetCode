import { useMemo, useState } from "react";
import { APP_NAME } from "../shared/brand";
import qrcode from "qrcode-generator";
import { SUPPORT, hasSupportLinks, upiLink } from "../shared/support";

/** QR code drawn as SVG rects, so no HTML injection and it scales crisply. */
function QrCode({ text, label }: { text: string; label: string }) {
  const cells = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const size = qr.getModuleCount();
    const dark: [number, number][] = [];
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (qr.isDark(r, c)) dark.push([r, c]);
    return { size, dark };
  }, [text]);
  const quiet = 4;
  const total = cells.size + quiet * 2;
  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      className="h-40 w-40 rounded-lg"
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={total} height={total} fill="#ffffff" />
      {cells.dark.map(([r, c]) => (
        <rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width={1} height={1} fill="#0E1726" />
      ))}
    </svg>
  );
}

export default function SupportCard({ highlight }: { highlight: boolean }) {
  const [copied, setCopied] = useState(false);
  if (!hasSupportLinks()) return null;
  const upi = upiLink();

  const copyUpi = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT.upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      id="support"
      className={`border-t pt-6 transition-colors ${highlight ? "border-tape" : "border-ink-700"}`}
    >
      <h2 className="font-display text-[28px] leading-tight font-bold">Support this project</h2>
      <p className="mt-4 max-w-prose text-[15px] text-soft">
        {APP_NAME} is free, has no ads and never collects your data. If it's helping your practice,
        you can chip in to keep it maintained when LeetCode changes things.
      </p>

      <div className="mt-4 flex flex-wrap items-start gap-6">
        {SUPPORT.githubSponsorsUrl && (
          <div>
            <a
              href={SUPPORT.githubSponsorsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-paper px-4 py-2 text-sm font-bold text-ink-900 hover:bg-white"
            >
              <span aria-hidden="true">♥</span> Sponsor on GitHub
            </a>
            <p className="mt-2 text-[13px] text-muted">Cards, worldwide. One-time or monthly.</p>
          </div>
        )}

        {upi && (
          <div className="flex items-start gap-4">
            <QrCode text={upi} label={`UPI QR code for ${SUPPORT.upiId}`} />
            <div className="text-sm">
              <p className="font-semibold">Pay with UPI</p>
              <p className="mt-1 text-[13px] text-muted">Scan with any UPI app, or copy the ID.</p>
              <div className="mt-3 flex items-center gap-2">
                <code className="rounded bg-ink-800 px-2 py-1 text-[13px]">{SUPPORT.upiId}</code>
                <button
                  onClick={copyUpi}
                  className="rounded border border-ink-700 px-2 py-1 text-[13px] font-semibold text-soft hover:border-muted hover:text-paper"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
