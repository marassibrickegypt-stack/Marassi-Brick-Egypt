export function getPgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth += 1) {
    const obj = current as { code?: unknown; errno?: unknown; cause?: unknown };
    if (typeof obj.code === 'string' && obj.code.trim()) return obj.code.trim();
    if (typeof obj.errno === 'string' && obj.errno.trim()) return obj.errno.trim();
    current = obj.cause;
  }
  return undefined;
}

export function collectErrorMessages(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current; depth += 1) {
    if (current instanceof Error) {
      if (current.message) parts.push(current.message);
      current = current.cause;
    } else if (typeof current === 'object') {
      const obj = current as { message?: unknown; cause?: unknown };
      if (typeof obj.message === 'string') parts.push(obj.message);
      current = obj.cause;
    } else {
      parts.push(String(current));
      break;
    }
  }
  return parts.join(' | ');
}

export function isDbUnavailableError(error: unknown): boolean {
  const code = getPgErrorCode(error);
  if (
    code &&
    [
      'ENOENT',
      'ECONNREFUSED',
      'ECONNRESET',
      'ENOTFOUND',
      'ETIMEDOUT',
      'EPIPE',
      'EACCES',
      '57P01',
      '57P02',
      '57P03',
      '08000',
      '08001',
      '08003',
      '08004',
      '08006',
    ].includes(code)
  ) {
    return true;
  }
  const msg = collectErrorMessages(error);
  return /ENOENT|ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|EPIPE|Connection terminated unexpectedly|Client has encountered a connection error|timeout exceeded when trying to connect|the database system is starting up|getaddrinfo/i.test(
    msg
  );
}

let lastDbUnavailableWarnAt = 0;
export function warnDbUnavailableOnce(context: string) {
  const now = Date.now();
  if (now - lastDbUnavailableWarnAt > 60000) {
    lastDbUnavailableWarnAt = now;
    console.warn(
      `[DB Offline Fallback] PostgreSQL unavailable during ${context}; serving baseline content without crashing.`
    );
  }
}

export function isTransientDbError(error: unknown): boolean {
  const code = getPgErrorCode(error);
  if (
    code &&
    [
      '57P01',
      '57P03',
      '08006',
      '08003',
      '08000',
      'ECONNRESET',
      'EPIPE',
      'ETIMEDOUT',
    ].includes(code)
  ) {
    return true;
  }
  const msg = collectErrorMessages(error);
  return /Connection terminated unexpectedly|ECONNRESET|EPIPE|ETIMEDOUT|terminating connection|Client has encountered a connection error/i.test(
    msg
  );
}

export async function withDbRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isTransientDbError(error)) {
      await new Promise((r) => setTimeout(r, 250));
      return await fn();
    }
    throw error;
  }
}
