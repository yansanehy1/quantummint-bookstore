export interface GrammarIssue {
    message: string;
    suggestion?: string;
    start: number;
    end: number;

}

export interface MathIssue {
    expression: string;
    result: {
        isValid: boolean;
        verification?: string;
        solution?: string;

        error?: string;
    };
}

export interface ScientificIssue {
    type: string;
    message: string;
    suggestion?: string;
    severity: 'high' | 'medium' | 'low';
    start: number;
    end: number;
}

export interface AnalysisResult {
    grammarIssues: GrammarIssue[];
    mathIssues: MathIssue[];
    scientificIssues: ScientificIssue[];
}

export const analyzeText = async (text: string): Promise<AnalysisResult> => {
    // Local STEM heuristics; full analysis is done by the TTS microservice.
    const { detectFormulas } = await import('./formulaDetector');
    const formulas = detectFormulas(text);
    return {
        grammarIssues: [],
        mathIssues: formulas
            .filter((f) => f.type !== 'chemistry')
            .map((f) => ({
                expression: f.content,
                result: { isValid: true, verification: 'Detected STEM expression' },
            })),
        scientificIssues: formulas
            .filter((f) => f.type === 'chemistry')
            .map((f) => ({
                type: 'chemistry',
                message: `Detected chemical formula ${f.content}`,
                severity: 'low' as const,
                start: f.index,
                end: f.end,
            })),
    };
};

/**
 * Lightweight client-side SSML scaffold when the STEM microservice is offline.
 * Inserts breaks + emphasis around detected formulas for browser SpeechSynthesis fallbacks.
 */
export const processTextWithSSML = (text: string, formulas: any[]): string => {
    if (!formulas?.length) {
        return `<speak><prosody rate="medium">${escapeXml(text)}</prosody></speak>`;
    }

    const sorted = [...formulas].sort(
        (a, b) => (a.index ?? a.start ?? 0) - (b.index ?? b.start ?? 0)
    );

    let cursor = 0;
    let body = '';
    for (const f of sorted) {
        const start = f.index ?? f.start ?? 0;
        const end = f.end ?? start + String(f.content || f.original || '').length;
        if (start > cursor) {
            body += `<prosody rate="medium">${escapeXml(text.slice(cursor, start))}</prosody>`;
        }
        const spoken = f.spoken || f.content || '';
        body += `<break time="300ms"/><prosody rate="slow"><emphasis level="strong">${escapeXml(spoken)}</emphasis></prosody><break time="300ms"/>`;
        cursor = end;
    }
    if (cursor < text.length) {
        body += `<prosody rate="medium">${escapeXml(text.slice(cursor))}</prosody>`;
    }
    return `<speak>${body}</speak>`;
};

function escapeXml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

