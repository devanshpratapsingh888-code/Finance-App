const MODEL = '@cf/openai/gpt-oss-20b';
const TIMEOUT_MS = 12_000;

export class AiServiceError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export function cloudflareConfig() {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
    return /^[a-f0-9]{32}$/i.test(accountId ?? '') && apiToken ? { accountId, apiToken } : null;
}

async function complete({ accountId, apiToken }, instructions, summary) {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    try {
        const reply = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
            redirect: 'error',
            signal,
            body: JSON.stringify({
                model: MODEL,
                max_tokens: 512,
                temperature: 0.2,
                messages: [
                    { role: 'system', content: instructions },
                    { role: 'user', content: JSON.stringify(summary) },
                ],
            }),
        });
        if (!reply.ok) {
            await reply.body?.cancel();
            if (reply.status === 429 || reply.status === 503) {
                throw new AiServiceError(503, 'AI summaries are temporarily unavailable. Try again later.');
            }
            throw new AiServiceError(502, 'Could not generate an AI summary.');
        }
        const payload = await reply.json();
        const replyText = payload?.choices?.[0]?.message?.content;
        if (typeof replyText === 'string' && replyText.trim() && replyText.length <= 4_000) return replyText.trim();
        throw new AiServiceError(502, 'Could not generate an AI summary.');
    } catch (error) {
        if (signal.aborted) throw new AiServiceError(504, 'The AI summary timed out. Try again later.');
        if (error instanceof AiServiceError) throw error;
        throw new AiServiceError(502, 'Could not generate an AI summary.');
    }
}

export function generateSpendingSummary(config, { month, incomePaise, expensePaise }) {
    return complete(config, 'Summarize the recorded monthly income and spending in at most three short sentences. '
        + 'Amounts are integer paise. Display them in INR (100 paise is 1 rupee). '
        + 'Use only the supplied facts. Do not infer spending categories or offer financial advice. '
        + 'Return plain text.', { month, incomePaise, expensePaise });
}

export async function generateChatExplanation(config, summary) {
    const explanation = await complete(config,
        'Explain only the supplied financial summary in one or two short plain-text sentences. '
        + 'FinTrack shows its own calculated figures alongside your text. Do not state a number, amount, percentage, date, '
        + 'or currency. Do not speculate about causes or provide financial advice.',
        summary);
    if (explanation.length > 500 || /[\p{N}\p{Sc}%@]|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|million|lac|lakh|crore|rupees?|inr|percent)\b/iu.test(explanation)) {
        throw new AiServiceError(502, 'Could not generate an AI explanation.');
    }
    return explanation;
}
