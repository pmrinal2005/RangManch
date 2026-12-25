import type { Extraction, PageBox } from "@/lib/contracts";
import { cx } from "../common/Button";

const SIZE = { title: "5.4cqw", heading: "4.6cqw", body: "3.3cqw", rule: "3.5cqw" } as const;

/** The page, laid out from extracted text and boxes. Text only, never markup. */
export function PageView({ extraction, active, className }: { extraction: Extraction; active?: string | null; className?: string }) {
  const { page, rules } = extraction;
  return (
    <div lang="en" className={cx("relative w-full overflow-hidden bg-white text-[#17131f]", className)} style={{ aspectRatio: page.aspect, containerType: "inline-size" }}>
      <div aria-hidden className="absolute inset-x-0 top-0 h-[2.5%] bg-[#f2b632]" />
      {page.blocks.map((b, i) => (
        <p
          key={i}
          className={cx("absolute flex items-center", b.style === "title" ? "font-bold" : b.style === "body" ? "font-normal" : "font-semibold")}
          style={{ left: `${b.box[0] * 100}%`, top: `${b.box[1] * 100}%`, width: `${b.box[2] * 100}%`, height: `${b.box[3] * 100}%`, fontSize: SIZE[b.style], lineHeight: 1.35, paddingInline: "2%" }}
        >
          {b.text}
        </p>
      ))}
      {rules.map((r) => (
        <span
          key={r.id}
          data-rule-box={r.id}
          aria-hidden
          className={cx("absolute rounded-[1cqw] border-2 transition-[opacity,background-color] duration-150", active === r.id ? "border-[#5a3fe0] bg-[#5a3fe0]/12 opacity-100" : "border-[#5a3fe0]/50 opacity-60")}
          style={{ left: `${r.box[0] * 100}%`, top: `${r.box[1] * 100}%`, width: `${r.box[2] * 100}%`, height: `${r.box[3] * 100}%` }}
        />
      ))}
    </div>
  );
}

/** Only the part of the page inside one box. */
export function PageCrop({ extraction, box }: { extraction: Extraction; box: PageBox }) {
  const pad = 0.012;
  const x = Math.max(0, box[0] - pad);
  const y = Math.max(0, box[1] - pad);
  const w = Math.min(1 - x, box[2] + pad * 2);
  const h = Math.min(1 - y, box[3] + pad * 2);
  return (
    <div aria-hidden className="relative w-full overflow-hidden rounded-chip border border-line-strong bg-white" style={{ aspectRatio: (w / h) * extraction.page.aspect }}>
      <div className="absolute" style={{ width: `${100 / w}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }}>
        <PageView extraction={extraction} />
      </div>
    </div>
  );
}
