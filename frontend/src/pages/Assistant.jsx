import { useEffect, useId, useRef, useState } from 'react';
import { MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useReport } from '../hooks/useReport';
import MainLayout from '../layout/MainLayout';
import { cn } from '../lib/utils';
import api, { getApiErrorMessage } from '../services/api';
import { formatINR } from '../utils/money';
import { formatReportMonth } from '../utils/reporting';

const suggestions = [
    'How much did I earn and spend this month?',
    'How much did I spend last month?',
    'Compare my spending with last month.',
    'Did I pay more with UPI or Cash?',
    'How are my savings goals doing?',
];
const newChatButton = 'inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60';

function LoadError({ message, onRetry }) {
    return (
        <div className="space-y-2 text-sm">
            <p role="alert" className="text-red-700">{message}</p>
            <button type="button" onClick={onRetry} className="font-semibold text-primary underline">Try again</button>
        </div>
    );
}

function Turn({ turn }) {
    return (
        <li className="space-y-2">
            <p className="ml-auto max-w-[90%] whitespace-pre-wrap break-words rounded-xl rounded-br-sm bg-primary/10 px-4 py-3 text-sm text-gray-900">
                <span className="sr-only">You asked. </span>{turn.question}
            </p>
            <div className="max-w-full rounded-xl rounded-bl-sm bg-gray-50 px-4 py-3 text-sm text-gray-700">
                <p className="whitespace-pre-wrap break-words"><span className="sr-only">Assistant. </span>{turn.answer}</p>
                {turn.figures.length > 0 && (
                    <dl className="mt-3 grid gap-2 sm:grid-cols-3">
                        {turn.figures.map(({ label, month, paise }) => (
                            <div key={label + (month ?? '')} className="min-w-0 rounded-lg bg-white px-3 py-2 ring-1 ring-gray-200">
                                <dt className="text-xs text-gray-600">{label}{month && ` · ${formatReportMonth(month)}`}</dt>
                                <dd className="break-words text-base font-semibold tabular-nums text-gray-900">{formatINR(paise)}</dd>
                            </div>
                        ))}
                    </dl>
                )}
            </div>
        </li>
    );
}

export default function Assistant() {
    const { currentUser } = useAuth();
    const consent = currentUser.aiConsent;
    const history = useReport('/ai/conversations');
    const [selected, setSelected] = useState(null);
    const [savedConversation, setSavedConversation] = useState(null);
    const [draft, setDraft] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(false);
    const editor = useRef(null);
    const transcript = useRef(null);
    const draftId = useId();
    const deleteTitleId = useId();
    const detail = useReport(selected && !savedConversation ? `/ai/conversations/${selected}` : null);
    const conversation = savedConversation ?? detail.data?.conversation;
    const turns = conversation?.turns ?? [];
    const canSend = consent && !busy && !detail.loading && !detail.error && turns.length < 30;

    useEffect(() => {
        const thread = transcript.current;
        if (thread) thread.scrollTop = thread.scrollHeight;
    }, [selected, turns.length]);

    function select(id) {
        setSelected(id);
        setSavedConversation(null);
        setDraft('');
        setError('');
    }

    function suggest(question) {
        setDraft(question);
        editor.current?.focus();
    }

    async function send(event) {
        event.preventDefault();
        const question = draft.trim();
        if (!canSend || !question) return;
        setError('');
        setBusy('send');
        try {
            const { data } = await api.post('/ai/chat', {
                question, ...(selected ? { conversationId: selected } : {}),
            }, { timeout: 22_000 });
            setSelected(data.conversation._id);
            setSavedConversation(data.conversation);
            setDraft('');
            history.retry();
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not send your question. Try again.'));
        } finally {
            setBusy('');
        }
    }

    async function remove() {
        setError('');
        setBusy('delete');
        try {
            await api.delete(`/ai/conversations/${selected}`);
            select(null);
            setConfirmDelete(false);
            history.retry();
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not delete this chat. Try again.'));
        } finally {
            setBusy('');
        }
    }

    return (
        <MainLayout title="Assistant">
            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
                <aside aria-label="Chat history" className="min-w-0 self-start space-y-3 rounded-xl border border-gray-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-gray-900">Chat history</h2>
                        <button type="button" disabled={Boolean(busy)} onClick={() => select(null)} className={newChatButton}>
                            <Plus aria-hidden="true" className="h-4 w-4" /> New chat
                        </button>
                    </div>
                    {history.loading && <p role="status" className="text-sm text-gray-600">Loading chats…</p>}
                    {history.error && <LoadError message={history.error} onRetry={history.retry} />}
                    {history.data?.items.length === 0 && <p className="text-sm text-gray-600">No saved chats yet.</p>}
                    <ul className="max-h-48 space-y-1 overflow-y-auto lg:max-h-[55vh]">
                        {history.data?.items.map(({ _id, title }) => (
                            <li key={_id} className="min-w-0">
                                <button type="button" title={title} aria-pressed={selected === _id} disabled={Boolean(busy)}
                                    onClick={() => select(_id)}
                                    className={cn('block w-full truncate rounded-lg px-3 py-2 text-left text-sm hover:bg-gray-100',
                                        selected === _id ? 'bg-primary/10 font-semibold text-primary' : 'text-gray-700')}>
                                    {title}
                                </button>
                            </li>
                        ))}
                    </ul>
                </aside>

                <section aria-label="Assistant conversation" aria-busy={Boolean(busy) || detail.loading}
                    className="min-w-0 rounded-xl border border-gray-200 bg-white">
                    <div className="flex min-w-0 items-center justify-between gap-3 border-b border-gray-100 p-4 sm:px-5">
                        <h2 className="min-w-0 break-words font-semibold text-gray-900">{conversation?.title ?? (selected ? 'Conversation' : 'New chat')}</h2>
                        {selected && (
                            <button type="button" disabled={Boolean(busy)} onClick={() => { setError(''); setConfirmDelete(true); }}
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">
                                <Trash2 aria-hidden="true" className="h-4 w-4" /> Delete chat
                            </button>
                        )}
                    </div>

                    <div ref={transcript} className="max-h-[55vh] min-w-0 space-y-4 overflow-y-auto p-4 sm:p-5" aria-live="polite">
                        {detail.loading && <p role="status" className="text-sm text-gray-600">Loading conversation…</p>}
                        {detail.error && <LoadError message={detail.error} onRetry={detail.retry} />}
                        {!selected && (
                            <div className="space-y-3">
                                <div className="flex items-center gap-2 text-gray-900">
                                    <MessageSquare aria-hidden="true" className="h-5 w-5 text-primary" />
                                    <p className="font-semibold">Ask about your recorded finances</p>
                                </div>
                                <ul aria-label="Suggested questions" className="flex flex-wrap gap-2">
                                    {suggestions.map((question) => (
                                        <li key={question} className="min-w-0">
                                            <button type="button" disabled={!canSend} onClick={() => suggest(question)}
                                                className="max-w-full rounded-lg border border-gray-200 px-3 py-2 text-left text-sm text-gray-700 hover:border-primary hover:text-primary disabled:opacity-60">
                                                {question}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {turns.length > 0 && <ol className="space-y-4">{turns.map((turn) => <Turn key={turn._id} turn={turn} />)}</ol>}
                        {busy === 'send' && <p role="status" className="text-sm text-gray-600">Preparing your answer…</p>}
                    </div>

                    <div className="space-y-3 border-t border-gray-100 p-4 sm:px-5">
                        {!consent ? (
                            <Link to="/settings" className="text-sm font-semibold text-primary underline underline-offset-2">Enable AI in Settings to send a question</Link>
                        ) : turns.length >= 30 ? (
                            <p className="text-sm text-gray-600">This chat is full. Start a new chat to keep asking questions.</p>
                        ) : (
                            <form onSubmit={send} className="space-y-2">
                                <label htmlFor={draftId} className="block text-sm font-semibold text-gray-800">Your question</label>
                                <div className="flex min-w-0 items-end gap-2">
                                    <textarea id={draftId} ref={editor} value={draft} onChange={(event) => setDraft(event.target.value)}
                                        required maxLength={500} rows={2} disabled={!canSend}
                                        className="w-full min-w-0 resize-y rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none disabled:bg-gray-50" />
                                    <button type="submit" disabled={!canSend || !draft.trim()} className={cn(newChatButton, 'shrink-0')}>
                                        <Send aria-hidden="true" className="h-4 w-4" /> Send
                                    </button>
                                </div>
                                <p className="text-xs text-gray-600">FinTrack calculates the figures. Cloudflare explains the results.</p>
                            </form>
                        )}
                        {error && !confirmDelete && <p role="alert" className="text-sm text-red-700">{error}</p>}
                    </div>
                </section>
            </div>
            {confirmDelete && (
                <Modal labelledBy={deleteTitleId} onDismiss={() => { setConfirmDelete(false); setError(''); }}
                    busy={busy === 'delete'} role="alertdialog" className="w-full max-w-sm p-5">
                    <h2 id={deleteTitleId} className="text-lg font-semibold text-gray-900">Delete this chat?</h2>
                    <p className="mt-2 text-sm text-gray-600">This permanently removes the saved conversation.</p>
                    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                        <button type="button" autoFocus disabled={busy === 'delete'} onClick={() => { setConfirmDelete(false); setError(''); }}
                            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700">Cancel</button>
                        <button type="button" disabled={busy === 'delete'} onClick={remove}
                            className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                            {busy === 'delete' ? 'Deleting…' : 'Delete chat'}
                        </button>
                    </div>
                </Modal>
            )}
        </MainLayout>
    );
}
