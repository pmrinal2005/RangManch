import { THEME_KEY } from "../themeKey";

/**
 * Runs in <head> before the first paint, so the drill never flashes dark.
 * Keep it in step with `applyTheme()` in theme.ts.
 */
export const BOOT_SCRIPT = `(function(){var d=document.documentElement,p=location.pathname;try{if(JSON.parse(localStorage.getItem("rm-settings")||"{}").reduceMotion)d.dataset.motion="reduce"}catch(e){}var m="dark";try{if(localStorage.getItem("${THEME_KEY}")==="light")m="light"}catch(e){}d.dataset.mode=m;d.dataset.theme=/^\\/drill(\\/|$)/.test(p)?"paper":m==="light"?"storybook":"stage"})()`;
