import { BrandMark } from "../shell/BrandMark";
import "./curtain.css";

/** A full-screen stage curtain. Closed it covers the page; `open` draws it back to the wings. */
export function Curtain({ open, eyebrow, title }: { open: boolean; eyebrow: string; title: string }) {
  return (
    <div className="curtain" data-open={open} aria-hidden={open} role="status">
      <div className="curtain__spotlight" />
      <div className="curtain__half curtain__half--left" />
      <div className="curtain__half curtain__half--right" />
      <div className="curtain__valance" />
      <div className="curtain__copy">
        <span className="curtain__mark">
          <BrandMark size={56} />
        </span>
        <span className="curtain__eyebrow">{eyebrow}</span>
        <span className="curtain__title">{title}</span>
      </div>
    </div>
  );
}
