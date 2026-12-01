export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit,
  fallbackError = 'Request failed.',
): Promise<T> {
  const resp = await fetch(input, init);
  const rawText = await resp.text();
  const trimmed = rawText.trim();
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();

  let parsed: any = null;
  const looksLikeJson =
    contentType.includes('application/json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');

  if (trimmed.length > 0 && looksLikeJson) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      parsed = null;
    }
  }

  if (parsed === null) {
    const looksLikeHtml =
      contentType.includes('text/html') ||
      trimmed.toLowerCase().startsWith('<!doctype') ||
      trimmed.toLowerCase().startsWith('<html');

    if (looksLikeHtml) {
      if (resp.status === 413) {
        throw new Error('The request payload is too large for the server proxy.');
      }
      throw new Error(
        `The server returned an HTML page instead of JSON (HTTP ${resp.status}). Please refresh the page and try again.`,
      );
    }

    if (!resp.ok) {
      throw new Error(trimmed || `${fallbackError} (HTTP ${resp.status})`);
    }

    throw new Error(`${fallbackError} (Unexpected non-JSON response)`);
  }

  if (!resp.ok) {
    throw new Error(parsed?.error || `${fallbackError} (HTTP ${resp.status})`);
  }

  return parsed as T;
}
