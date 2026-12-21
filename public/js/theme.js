(() => {
    let dark = false;
    try { dark = localStorage.getItem('devconnect-theme') === 'dark'; } catch {}
    // Apply before the first render to avoid a flash of the wrong theme.
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const apply = () => {
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        document.querySelectorAll('[data-theme-toggle]').forEach(button => {
            button.setAttribute('aria-pressed',String(dark));
            button.textContent = dark ? 'Light mode' : 'Dark mode';
        });
    };
    const bind = () => {
        apply();
        document.querySelectorAll('[data-theme-toggle]').forEach(button => button.addEventListener('click',() => {
            dark = !dark;
            try { localStorage.setItem('devconnect-theme',dark?'dark':'light'); } catch {}
            apply();
        }));
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});
    else bind();
})();
