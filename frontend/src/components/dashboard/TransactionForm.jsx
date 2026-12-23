import { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { getApiErrorMessage } from '../../services/api';
import { paiseToRupeeInput, rupeesToPaise } from '../../utils/money';
import Modal from '../Modal';

const transactionSchema = z.object({
    title: z.string().trim().min(1, 'Enter a title').max(100, 'Use 100 characters or fewer'),
    amount: z.string().transform((rupees, context) => {
        const paise = rupeesToPaise(rupees);
        if (paise === null || paise < 1) {
            context.addIssue({ code: 'custom', message: 'Enter a positive amount with up to two decimal places' });
            return z.NEVER;
        }
        return paise;
    }),
    type: z.enum(['expense', 'income']),
    categoryId: z.string().min(1, 'Choose a category'),
    date: z.iso.date({ error: 'Enter a valid date' }),
    description: z.string().trim(),
    paymentMethod: z.string().trim(),
});

const inputClass = 'w-full min-w-0 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/20';

function resolveTransaction(values) {
    const result = transactionSchema.safeParse(values);
    if (result.success) return { values: result.data, errors: {} };

    const errors = Object.fromEntries(result.error.issues.map(({ path, code, message }) => [path[0], { type: code, message }]));
    return { values: {}, errors };
}

function FormField({ id, label, error, children }) {
    return (
        <div className="min-w-0 space-y-1">
            <label htmlFor={id} className="block text-sm font-semibold text-gray-700">{label}</label>
            {children}
            {error && <p id={`${id}-error`} role="alert" className="text-xs text-red-600">{error.message}</p>}
        </div>
    );
}

function ReceiptImage({ file }) {
    const [url, setUrl] = useState('');
    useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
    return (
        <details className="mb-4 rounded-lg border border-gray-200 p-3 text-sm"
            onToggle={(event) => { if (event.currentTarget.open && !url) setUrl(URL.createObjectURL(file)); }}>
            <summary className="cursor-pointer font-semibold text-primary">View the uploaded receipt</summary>
            {url && <img src={url} alt="Uploaded receipt" className="mx-auto mt-3 max-h-72 max-w-full object-contain" />}
        </details>
    );
}

export default function TransactionForm({ transaction, receipt, categories, onSave, onClose }) {
    const headingId = useId();
    const [duplicate, setDuplicate] = useState(Boolean(receipt?.duplicate));
    const [allowDuplicate, setAllowDuplicate] = useState(false);
    const initialDate = (transaction?.date ?? receipt?.fields.date ?? new Date().toISOString()).slice(0, 10);
    const heading = receipt ? 'Review receipt' : transaction ? 'Edit transaction' : 'Add transaction';
    const { register, handleSubmit, control, setValue, setError, formState } = useForm({
        resolver: resolveTransaction,
        defaultValues: {
            title: transaction?.title ?? receipt?.fields.merchant ?? '',
            amount: transaction ? paiseToRupeeInput(transaction.amount) : Number.isSafeInteger(receipt?.fields.amountPaise)
                ? paiseToRupeeInput(receipt.fields.amountPaise) : '',
            type: transaction?.type ?? 'expense',
            categoryId: transaction?.categoryId ?? receipt?.fields.categoryId ?? '',
            date: initialDate,
            description: transaction?.description ?? '',
            paymentMethod: transaction?.paymentMethod ?? '',
        },
    });
    const { errors, isSubmitting } = formState;
    const type = useWatch({ control, name: 'type' });
    const options = categories.filter((category) => category.type === type);

    function fieldProps(name, rules) {
        const id = `transaction-${name}`;
        return {
            ...register(name, rules), id, className: inputClass,
            'aria-invalid': Boolean(errors[name]),
            'aria-describedby': errors[name] ? `${id}-error` : undefined,
        };
    }

    async function save(fields) {
        if (!options.some((option) => option.id === fields.categoryId)) {
            setError('categoryId', { message: 'Choose a category for this type' });
            return;
        }

        try {
            const date = transaction && fields.date === initialDate ? transaction.date : fields.date;
            await onSave({ ...fields, date }, allowDuplicate);
        } catch (error) {
            if (error.response?.data?.duplicate) setDuplicate(true);
            setError('root', { message: getApiErrorMessage(error, 'Could not save the transaction. Please try again.') });
        }
    }

    return (
        <Modal labelledBy={headingId} onDismiss={onClose} busy={isSubmitting} className="max-w-lg p-4 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-2">
                <h2 id={headingId} className="text-xl font-bold text-gray-900">{heading}</h2>
                <button type="button" aria-label="Close transaction form" disabled={isSubmitting} onClick={onClose}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-gray-500 hover:bg-gray-100 disabled:opacity-50">
                    <X className="h-5 w-5" />
                </button>
            </div>
            {receipt && <ReceiptImage file={receipt.file} />}
            <form noValidate onSubmit={handleSubmit(save)} aria-busy={isSubmitting} className="space-y-5">
                <fieldset disabled={isSubmitting} className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                        <FormField id="transaction-title" label={receipt ? 'Merchant' : 'Title'} error={errors.title}>
                            <input {...fieldProps('title')} autoFocus maxLength={100} />
                        </FormField>
                    </div>
                    <FormField id="transaction-amount" label="Amount (₹)" error={errors.amount}>
                        <input {...fieldProps('amount')} inputMode="decimal" />
                    </FormField>
                    <FormField id="transaction-date" label="Date" error={errors.date}>
                        <input {...fieldProps('date')} type="date" />
                    </FormField>
                    {!receipt && (
                        <FormField id="transaction-type" label="Type" error={errors.type}>
                            <select {...fieldProps('type', { onChange: () => setValue('categoryId', '', { shouldDirty: true }) })}>
                                <option value="expense">Expense</option>
                                <option value="income">Income</option>
                            </select>
                        </FormField>
                    )}
                    <FormField id="transaction-categoryId" label="Category" error={errors.categoryId}>
                        <select {...fieldProps('categoryId')}>
                            <option value="">{options.length ? 'Choose a category' : 'No categories for this type'}</option>
                            {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                        </select>
                    </FormField>
                    <FormField id="transaction-paymentMethod" label="Payment method (optional)" error={errors.paymentMethod}>
                        <input {...fieldProps('paymentMethod')} placeholder="e.g. UPI or Cash" />
                    </FormField>
                    <div className="sm:col-span-2">
                        <FormField id="transaction-description" label="Description (optional)" error={errors.description}>
                            <textarea {...fieldProps('description')} rows={3} />
                        </FormField>
                    </div>
                </fieldset>
                {duplicate && (
                    <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                        <input type="checkbox" checked={allowDuplicate} disabled={isSubmitting}
                            onChange={(event) => setAllowDuplicate(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                        This exact image is already attached to an expense. Save another expense anyway.
                    </label>
                )}
                {errors.root && <p role="alert" className="text-sm text-red-600">{errors.root.message}</p>}
                <div className="flex flex-wrap justify-end gap-3">
                    <button type="button" disabled={isSubmitting} onClick={onClose}
                        className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 disabled:opacity-50">
                        Cancel
                    </button>
                    <button type="submit" disabled={isSubmitting || !options.length || (duplicate && !allowDuplicate)}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50">
                        {isSubmitting ? 'Saving...' : receipt ? 'Confirm and save expense' : transaction ? 'Save changes' : 'Add transaction'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
