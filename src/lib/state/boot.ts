import { THEME_KEY } from "../themeKey";

/**
 * Runs in <head> before the first paint, so no page, the drill included, flashes the wrong theme.
 * Keep it in step with `applyTheme()` in theme.ts.
 */
export const BOOT_SCRIPT = `(function(){var d=document.documentElement,p=location.pathname;try{if(JSON.parse(localStorage.getItem("rm-settings")||"{}").reduceMotion)d.dataset.motion="reduce"}catch(e){}var m="dark";try{if(localStorage.getItem("${THEME_KEY}")==="light")m="light"}catch(e){}d.dataset.mode=m;d.dataset.theme=m!=="light"?"stage":/^\\/drill(\\/|$)/.test(p)?"paper":"storybook"})()`;
