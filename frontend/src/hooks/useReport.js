import { useEffect, useState } from 'react';
import api, { getApiErrorMessage } from '../services/api';

export function useReport(path) {
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState(null);

    useEffect(() => {
        if (!path) return;
        const controller = new AbortController();
        api.get(path, { signal: controller.signal }).then(({ data }) => {
            if (!controller.signal.aborted) setResult({ path, revision, data, error: '' });
        }).catch((error) => {
            if (!controller.signal.aborted) {
                setResult({ path, revision, data: null, error: getApiErrorMessage(error, 'Could not load this report.') });
            }
        });
        return () => controller.abort();
    }, [path, revision]);

    const settled = result !== null && result.path === path && result.revision === revision;
    return {
        data: settled ? result.data : null,
        error: settled ? result.error : '',
        loading: Boolean(path) && !settled,
        retry: () => setRevision((current) => current + 1),
    };
}
