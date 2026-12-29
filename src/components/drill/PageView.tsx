import type { Extraction, PageBox } from "@/lib/contracts";
import { cx } from "../common/style";

const SIZE = { title: "5.4cqw", heading: "4.6cqw", body: "3.3cqw", rule: "3.5cqw" } as const;
const place = (b: PageBox) => ({ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%` });

/**
 * The page with a box around each rule. It shows the uploaded picture when
 * there is one, otherwise the extracted text in its place. Text only, never markup.
 */
export function PageView({ extraction, image, active, className }: { extraction: Extraction; image?: string | null; active?: string | null; className?: string }) {
  const { page, rules } = extraction;
  return (
    <div lang="en" className={cx("page-sheet relative block w-full overflow-hidden bg-white text-[#17131f]", className)} style={{ aspectRatio: page.aspect, containerType: "inline-size" }}>
      {image ? (
        // The file stays on the device as an object URL, so next/image has nothing to optimise.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="absolute inset-0 size-full object-fill" />
      ) : (
        <>
          <div aria-hidden className="absolute inset-x-0 top-0 h-[2.5%] bg-[#f2b632]" />
          {page.blocks.map((b, i) => (
            <p key={i} className={cx("absolute flex items-center", b.style === "title" ? "font-extrabold" : b.style === "body" ? "font-normal" : "font-semibold")} style={{ ...place(b.box), fontSize: SIZE[b.style], lineHeight: 1.35, paddingInline: "2%" }}>
              {b.text}
            </p>
          ))}
        </>
      )}
      {rules.map((r) => (
        <span
          key={r.id}
          data-rule-box={r.id}
          aria-hidden
          className={cx("absolute rounded-[1cqw] border-2 transition-[opacity,background-color] duration-150", active === r.id ? "border-[#5a3fe0] bg-[#5a3fe0]/15 opacity-100" : "border-[#5a3fe0]/50 opacity-60")}
          style={place(r.box)}
        />
      ))}
    </div>
  );
}

/** The box with a little margin, and the width over height of that cut. */
function cut(extraction: Extraction, box: PageBox) {
  const pad = 0.012;
  const x = Math.max(0, box[0] - pad);
  const y = Math.max(0, box[1] - pad);
  const w = Math.min(1 - x, box[2] + pad * 2);
  const h = Math.min(1 - y, box[3] + pad * 2);
  return { x, y, w, h, ratio: (w / h) * extraction.page.aspect };
}
export const cropRatio = (extraction: Extraction, box: PageBox) => cut(extraction, box).ratio;

/** Only the part of the page inside one box. */
export function PageCrop({ extraction, image, box }: { extraction: Extraction; image?: string | null; box: PageBox }) {
  // Without the real picture, a crop of a read page would only be the extracted
  // text again, cut to a box it was never set in. The sample page is its text.
  if (!image && !extraction.sample) return null;
  const { x, y, w, h, ratio } = cut(extraction, box);
  return (
    <span aria-hidden className="page-sheet block w-full overflow-hidden rounded-chip border border-line-strong bg-white">
      <span className="relative block w-full overflow-hidden" style={{ aspectRatio: ratio }}>
        <span className="absolute block" style={{ width: `${100 / w}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }}>
          <PageView extraction={extraction} image={image} />
        </span>
      </span>
    </span>
  );
}
