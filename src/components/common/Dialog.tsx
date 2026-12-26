"use client";
import type { ComponentProps } from "react";
import { Sheet } from "./Sheet";

/** A centred dialog. Same focus trap, Escape and scrim as every other layer. */
export function Dialog(props: Omit<ComponentProps<typeof Sheet>, "side">) {
  return <Sheet side="center" {...props} />;
}
