// The embedded editor hides Save but still handles the keyboard shortcut (ateeducacion/exelearning#55).
const requested = new URLSearchParams(location.search).get('parent') ?? '';
// Only talk to an app origin listed in the embedding config baked into embed.html.
const trusted: string[] = (window as any).__EXE_EMBEDDING_CONFIG__?.trustedOrigins ?? [];
const parentOrigin = trusted.includes(requested) ? requested : undefined;
window.addEventListener(
    'keydown',
    (event) => {
        if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (parentOrigin && !event.repeat) window.parent.postMessage({ type: 'REQUEST_SAVE' }, parentOrigin);
        }
    },
    true,
);
