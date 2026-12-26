import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShowcaseStage } from "@/components/stage/routes";
import { findShowcase, SHOWCASES } from "@/fixtures/showcases";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => SHOWCASES.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = findShowcase((await params).slug);
  return s ? { title: s.language === "en" ? s.title : `${s.title} (${s.titleEnglish})`, description: s.brief } : {};
}

export default async function ShowcasePage({ params }: Props) {
  const { slug } = await params;
  if (!findShowcase(slug)) notFound();
  return <ShowcaseStage slug={slug} />;
}
