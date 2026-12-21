(() => {
    let dark = false;
    try { dark = localStorage.getItem('devconnect-theme') === 'dark'; } catch {}
    const apply = () => {
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        document.querySelectorAll('[data-theme-toggle]').forEach(button => {
            button.setAttribute('aria-pressed',String(dark));
            button.textContent = dark ? 'Light mode' : 'Dark mode';
        });
    };
    apply();
    document.querySelectorAll('[data-theme-toggle]').forEach(button => button.addEventListener('click',() => {
        dark = !dark;
        try { localStorage.setItem('devconnect-theme',dark?'dark':'light'); } catch {}
        apply();
    }));
})();
