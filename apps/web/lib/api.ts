export function getApiBase(): string {
  if (typeof window !== 'undefined') {
    return '/api';
  }
  const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  return `${base.replace(/\/$/, '')}/api`;
}

function resolveUrl(path: string): string {
  const base = getApiBase();
  return path.startsWith('/') ? `${base}${path}` : `${base}/${path}`;
}

async function readErrorMessage(res: Response): Promise<string> {
  let message = `Error ${res.status}`;
  try {
    const data = (await res.json()) as {
      message?: string | string[];
      error?: string;
    };
    if (Array.isArray(data?.message)) {
      message = data.message.join(', ');
    } else if (typeof data?.message === 'string' && data.message) {
      message = data.message;
    } else if (typeof data?.error === 'string' && data.error) {
      message = data.error;
    }
  } catch {
    try {
      const text = await res.text();
      if (text) message = text;
    } catch {
      /* ignore */
    }
  }
  return message;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export async function postJson<T = unknown>(
  path: string,
  body: unknown,
  init?: Omit<RequestInit, 'method' | 'body'>,
): Promise<T> {
  const res = await fetch(resolveUrl(path), {
    ...init,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    body: JSON.stringify(body),
  });

  return parseJsonResponse<T>(res);
}

export async function getJson<T = unknown>(
  path: string,
  init?: Omit<RequestInit, 'method' | 'body'>,
): Promise<T> {
  const res = await fetch(resolveUrl(path), {
    ...init,
    method: 'GET',
    headers: {
      ...init?.headers,
    },
  });

  return parseJsonResponse<T>(res);
}
