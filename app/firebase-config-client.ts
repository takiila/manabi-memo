import { DeadlineError, settleWithin } from "./async-deadline.ts";

type PublicAuthConfig = {
  enabled: boolean;
  config?: { apiKey: string; appId: string; authDomain: string; projectId: string };
};

export type AuthConfigFailure = 'network' | 'timeout' | 'http' | 'invalid' | 'sdk-timeout';

export class AuthConfigError extends Error {
  readonly reason: AuthConfigFailure;
  constructor(reason: AuthConfigFailure, message: string) {
    super(message);
    this.reason = reason;
    this.name = 'AuthConfigError';
  }
}

/** Never mistake a failed request or malformed response for intentionally disabled auth. */
export async function loadPublicAuthConfig(
  request: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<PublicAuthConfig> {
  const controller = new AbortController();
  try {
    return await settleWithin(readConfig(), timeoutMs, '認証サーバーの応答がありません。通信を確認して再試行してください。', () => controller.abort());
  } catch (cause) {
    if (cause instanceof AuthConfigError) throw cause;
    if (cause instanceof DeadlineError) throw new AuthConfigError('timeout', cause.message);
    throw new AuthConfigError('network', '認証サーバーに接続できません。通信を確認して再試行してください。');
  }

  async function readConfig(): Promise<PublicAuthConfig> {
    const response = await request('/api/auth/config', { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new AuthConfigError('http', '認証設定を取得できませんでした。時間を置いて再試行してください。');
    let value: unknown;
    try { value = await response.json(); }
    catch (cause) {
      if (cause instanceof SyntaxError) throw new AuthConfigError('invalid', '認証設定の応答を読み取れませんでした。');
      throw cause;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new AuthConfigError('invalid', '認証設定の形式が不正です。');
    }
    const result = value as Record<string, unknown>;
    if (result.enabled === false) return { enabled: false };
    const config = result.config;
    if (result.enabled !== true || !config || typeof config !== 'object' || Array.isArray(config)) {
      throw new AuthConfigError('invalid', '認証設定の形式が不正です。');
    }
    const fields = config as Record<string, unknown>;
    if (['apiKey', 'appId', 'authDomain', 'projectId'].some(key => typeof fields[key] !== 'string' || !(fields[key] as string).trim())) {
      throw new AuthConfigError('invalid', '認証設定に必要な情報がありません。');
    }
    return { enabled: true, config: {
      apiKey: fields.apiKey as string, appId: fields.appId as string,
      authDomain: fields.authDomain as string, projectId: fields.projectId as string,
    } };
  }
}

// Share one attempt. A rejected or timed-out attempt must not poison later retries.
export function createAuthLoader<T>(
  initialize: (config: NonNullable<PublicAuthConfig['config']>) => Promise<T>,
  request?: typeof fetch,
  sdkTimeoutMs = 10000,
) {
  let cached: Promise<T | null> | null = null;
  async function start() {
    const result = await loadPublicAuthConfig(request);
    if (!result.enabled || !result.config) return null;
    try {
      return await settleWithin(initialize(result.config), sdkTimeoutMs, '認証機能の初期化が時間内に完了しませんでした。再試行してください。');
    } catch (cause) {
      if (cause instanceof DeadlineError) throw new AuthConfigError('sdk-timeout', cause.message);
      throw cause;
    }
  }
  return () => cached ??= start().catch(cause => {
    cached = null;
    throw cause;
  });
}
