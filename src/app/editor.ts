import { EmbeddingClient } from '../../editor/app/embedding/EmbeddingClient.js';
import { t } from './i18n.ts';

/** The GitHub token stays on the app origin. Only the trusted editor receives the project. */
export async function openEditor(container: HTMLElement, editorOrigin: string, bytes: ArrayBuffer, filename: string) {
    if (!editorOrigin || editorOrigin === location.origin) throw new Error(t('editorOrigin'));
    const iframe = document.createElement('iframe');
    const client = new EmbeddingClient(iframe, { editorOrigin, timeoutMs: 120_000 });
    iframe.title = 'eXeLearning';
    iframe.allow = 'clipboard-read; clipboard-write; fullscreen';
    const ready = client.ready();
    iframe.src = `${editorOrigin}/editor/embed.html?parent=${encodeURIComponent(location.origin)}`;
    container.replaceChildren(iframe);
    try {
        const { capabilities } = await ready;
        if (!Array.isArray(capabilities) || !['OPAQUE_PREVIEW', 'OPEN_FILE', 'REQUEST_SAVE', 'CONFIRM_SAVE', 'REQUEST_EXPORT'].every((name) => capabilities.includes(name))) {
            throw new Error(t('editorCompatibility'));
        }
        await client.openFile({ bytes, filename });
        return client;
    } catch (error) {
        client.destroy();
        iframe.remove();
        throw error;
    }
}
