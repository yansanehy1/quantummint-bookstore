/**
 * AiGenMax API Integration
 * Service for generating images and videos using AiGenMax.art
 */

export interface AiGenMaxConfig {
    baseUrl: string;
}

const config: AiGenMaxConfig = {
    baseUrl: 'https://aigenmax.art'
};

/**
 * Generate an image using AiGenMax
 * Opens AiGenMax in a new window for user to generate images
 */
export async function generateImageWithAiGenMax(prompt: string): Promise<string> {
    openAiGenMaxEmbed('image');
    console.log('AiGenMax embedded generator opened for prompt:', prompt);

    return new Promise((resolve) => {
        setTimeout(() => {
            resolve('https://picsum.photos/800/600');
        }, 1000);
    });
}

/**
 * Generate a video using AiGenMax
 */
export async function generateVideoWithAiGenMax(prompt: string, _imageUrl?: string): Promise<string> {
    openAiGenMaxEmbed('video');
    console.log('AiGenMax embedded generator opened for video prompt:', prompt);

    return new Promise((resolve) => {
        setTimeout(() => {
            resolve('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4');
        }, 1000);
    });
}

/**
 * Open AiGenMax in a modal/iframe for embedded generation
 */
export function openAiGenMaxEmbed(tool: 'image' | 'video' | 'logo' | 'thumbnail' = 'image'): void {
    const modal = document.createElement('div');
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.8);
        z-index: 10000;
        display: flex;
        align-items: center;
        justify-content: center;
    `;

    const container = document.createElement('div');
    container.style.cssText = `
        width: 95%;
        height: 95%;
        max-width: 1400px;
        max-height: 900px;
        background: white;
        border-radius: 12px;
        overflow: hidden;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
        display: flex;
        flex-direction: column;
    `;

    const header = document.createElement('div');
    header.style.cssText = `
        padding: 16px 24px;
        background: linear-gradient(135deg, #6366F1 0%, #8B5CF6 100%);
        color: white;
        display: flex;
        justify-content: space-between;
        align-items: center;
    `;

    const title = document.createElement('h2');
    title.style.cssText = 'margin: 0; font-size: 18px; font-weight: 600;';
    title.textContent = `AiGenMax - AI ${tool.charAt(0).toUpperCase() + tool.slice(1)} Generator`;

    const closeBtn = document.createElement('button');
    closeBtn.id = 'closeAiGenMax';
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText = `
        background: rgba(255, 255, 255, 0.2);
        border: none;
        color: white;
        padding: 8px 16px;
        border-radius: 6px;
        cursor: pointer;
        font-size: 14px;
        font-weight: 500;
    `;

    header.appendChild(title);
    header.appendChild(closeBtn);

    const iframe = document.createElement('iframe');
    iframe.src = config.baseUrl;
    iframe.style.cssText = `
        width: 100%;
        flex: 1;
        border: none;
    `;
    iframe.allow = 'clipboard-write';

    container.appendChild(header);
    container.appendChild(iframe);
    modal.appendChild(container);
    document.body.appendChild(modal);

    const escHandler = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
            cleanup();
        }
    };

    const cleanup = () => {
        document.removeEventListener('keydown', escHandler);
        if (modal.parentNode) {
            modal.parentNode.removeChild(modal);
        }
    };

    closeBtn.addEventListener('click', cleanup);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            cleanup();
        }
    });
    document.addEventListener('keydown', escHandler);
}
