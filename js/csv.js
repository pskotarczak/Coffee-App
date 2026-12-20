/**
 * A small CSV reader (RFC 4180) for the published Google Sheet.
 *
 * Handles commas, double quotes ("") and line breaks inside quoted fields,
 * empty fields, CRLF / LF / CR line endings, a UTF-8 byte-order mark and an
 * optional newline at the end of the file.
 *
 *   parseCSV('a,"b, c"\r\n1,2')  ->  [['a', 'b, c'], ['1', '2']]
 */
export function parseCSV(text) {
  const src = text == null ? '' : String(text);
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = src.charCodeAt(0) === 0xfeff ? 1 : 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (src[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c === '"' && field === '') {
      quoted = true;
    } else {
      field += c;
    }
  }

  if (field !== '' || row.length > 0 || quoted) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
