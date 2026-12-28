"use client";
import { useEffect } from "react";
import { S } from "../strings";

/** Keeps the tab named after the project, even when Next re-applies the page's own title. */
export function useDocumentTitle(name: string | null) {
  useEffect(() => {
    if (!name) return;
    const before = document.title;
    const wanted = `${name} | ${S.brand}`;
    const apply = () => {
      if (document.title !== wanted) document.title = wanted;
    };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      watch.disconnect();
      if (document.title === wanted) document.title = before;
    };
  }, [name]);
}
