export function isResetEmailConfigured() {
    return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM_EMAIL?.trim());
}

async function sendAccountEmail(email, token, path, subject, action, lifetimeMinutes) {
    const url = new URL(path, process.env.CLIENT_URL);
    url.hash = new URLSearchParams({ token }).toString();
    const expiration = `This link expires in ${lifetimeMinutes} minutes and can be used once.`;
    const ignore = 'If you did not request this, you can ignore this email.';
    const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL.trim(),
            to: [email],
            subject,
            text: `${action}: ${url}\n\n${expiration}\n${ignore}`,
            html: `<p><a href="${url}">${action}</a></p><p>${expiration}</p><p>${ignore}</p>`,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error('Email provider rejected the message');
}

export function sendResetEmail(email, token, lifetimeMinutes) {
    return sendAccountEmail(email, token, '/reset-password', 'Reset your FinTrack password',
        'Reset your FinTrack password', lifetimeMinutes);
}

export function sendRegistrationEmail(email, token, lifetimeMinutes) {
    return sendAccountEmail(email, token, '/signup', 'Verify your FinTrack email',
        'Finish creating your FinTrack account', lifetimeMinutes);
}
