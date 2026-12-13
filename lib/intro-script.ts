/** Inline <head> script: flags the first visit of the session before first paint so the overlay never flashes. */
export const introScript = `(function(){try{if(sessionStorage.getItem('hp-intro')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;document.documentElement.setAttribute('data-intro','')}catch(e){}})()`;
