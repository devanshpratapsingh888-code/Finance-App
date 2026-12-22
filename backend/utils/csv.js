export const CSV_MAX_BYTES = 1_000_000;
export const CSV_MAX_ROWS = 1_000;

export class CsvError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}

export function parseCsv(buffer) {
    if (!Buffer.isBuffer(buffer) || !buffer.length) throw new CsvError('Choose a nonempty CSV file');
    if (buffer.length > CSV_MAX_BYTES) throw new CsvError('CSV files must be 1 MB or smaller', 413);
    let text;
    try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
        throw new CsvError('Save the CSV as UTF-8 and try again');
    }
    if (text.includes('\0')) throw new CsvError('The file must be a text CSV');

    const records = [];
    let cells = [];
    let field = '';
    let state = 'start';
    let line = 1;
    let row = 1;

    function finishField() {
        cells.push(field);
        field = '';
        state = 'start';
    }

    function finishRecord() {
        if (!cells.length && state === 'start') return;
        finishField();
        records.push({ row, cells });
        cells = [];
        if (records.length > CSV_MAX_ROWS + 1) throw new CsvError('CSV files can contain at most 1,000 data rows', 413);
    }

    for (let index = 0; index < text.length; index++) {
        const char = text[index];
        const newline = char === '\r' || char === '\n';
        const crlf = char === '\r' && text[index + 1] === '\n';
        if (state === 'quoted') {
            if (char === '"' && text[index + 1] === '"') {
                field += '"';
                index++;
            } else if (char === '"') {
                state = 'closed';
            } else {
                field += crlf ? '\r\n' : char;
                if (newline) line++;
                if (crlf) index++;
            }
        } else if (char === ',') {
            finishField();
        } else if (newline) {
            finishRecord();
            if (crlf) index++;
            line++;
            row = line;
        } else if (char === '"' && state === 'start') {
            state = 'quoted';
        } else if (char === '"' || state === 'closed') {
            throw new CsvError(`Unexpected text or quote on CSV line ${line}`);
        } else {
            field += char;
            state = 'bare';
        }
    }

    if (state === 'quoted') throw new CsvError(`Unclosed quote in CSV row starting on line ${row}`);
    finishRecord();
    return records;
}

const FORMULA_PREFIX = /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/u;

export function csvRow(cells) {
    return cells.map((value) => {
        const text = String(value ?? '');
        const safe = FORMULA_PREFIX.test(text) ? "'" + text : text;
        return '"' + safe.replaceAll('"', '""') + '"';
    }).join(',') + '\r\n';
}
