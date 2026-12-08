export async function api(path, { method = 'GET', body, signal } = {}) {
  const form = body instanceof FormData;
  const response = await fetch('/api' + path, {
    method, signal,
    headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.message), { status: response.status });
  return result;
}

export const dateTime = value => value ? new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
}).format(new Date(value)) + ' IST' : '';

export function istInput(value) {
  if (!value) return '';
  const shifted = new Date(+new Date(value) + 330 * 60000);
  return shifted.toISOString().slice(0, 16);
}

export const toIst = value => value ? value + ':00+05:30' : '';

