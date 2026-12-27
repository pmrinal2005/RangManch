import { THEME_KEY } from "../themeKey";

export const SIDE_KEY = "rm-side";

/**
 * Runs in <head> before the first paint, so the sidebar never jumps and the
 * drill never flashes dark. Keep it in step with `effective()` in ui.ts and
 * `applyTheme()` in theme.ts.
 */
export const BOOT_SCRIPT = `(function(){var d=document.documentElement,p=location.pathname,s=null;try{s=localStorage.getItem("${SIDE_KEY}");if(JSON.parse(localStorage.getItem("rm-settings")||"{}").reduceMotion)d.dataset.motion="reduce"}catch(e){}d.dataset.side=/^\\/(story|showcase|drill)(\\/|$)/.test(p)?"collapsed":s==="expanded"||s==="collapsed"?s:innerWidth>=1280?"expanded":"collapsed";var m="dark";try{if(localStorage.getItem("${THEME_KEY}")==="light")m="light"}catch(e){}d.dataset.mode=m;d.dataset.theme=/^\\/drill(\\/|$)/.test(p)?"paper":m==="light"?"storybook":"stage"})()`;
