import { Home } from "lucide-react";
import Link from "next/link";
import { S } from "@/lib/strings";
import { EmptyStage } from "./EmptyStage";
import { buttonStyle } from "./style";
import { STUDIO } from "@/lib/routes";

/** "This scene is missing", with one way out. */
export function Missing({ text = S.missing.text }: { text?: string }) {
  return (
    <section className="mx-auto grid min-h-dvh w-full max-w-md content-center justify-items-center px-4 py-10 text-center">
      <EmptyStage className="w-full max-w-xs" />
      <h1 className="mt-6 text-section font-extrabold tracking-[-0.01em]">{S.missing.title}</h1>
      <p className="mt-2 text-body text-text-2">{text}</p>
      <Link href={STUDIO} className={buttonStyle("primary", "mt-6")}>
        <Home size={18} strokeWidth={2} aria-hidden />
        {S.nav.home}
      </Link>
    </section>
  );
}
