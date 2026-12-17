interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

interface ScheduledController {
  cron: string;
  scheduledTime: number;
  noRetry(): void;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface Env {
  ASSETS: Fetcher;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return env.ASSETS.fetch(request);
  },

  async scheduled(
    controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
    const supabaseKey = (
      env.SUPABASE_ANON_KEY ||
      env.SUPABASE_PUBLISHABLE_KEY ||
      env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      ''
    ).trim();

    if (!supabaseUrl || !supabaseKey) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          event: 'supabase_keepalive_skipped',
          reason: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY / SUPABASE_PUBLISHABLE_KEY',
          cron: controller.cron,
          scheduledTime: controller.scheduledTime,
        }),
      );
      return;
    }

    const pingUrl = `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/app_config?select=key&limit=1`;

    const pingTask = (async () => {
      try {
        const res = await fetch(pingUrl, {
          method: 'GET',
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        });
        await res.text();

        if (!res.ok) {
          console.error(
            JSON.stringify({
              level: 'error',
              event: 'supabase_keepalive',
              ok: false,
              status: res.status,
              cron: controller.cron,
              scheduledTime: controller.scheduledTime,
            }),
          );
          return;
        }

        console.log(
          JSON.stringify({
            level: 'info',
            event: 'supabase_keepalive',
            ok: true,
            status: res.status,
            cron: controller.cron,
            scheduledTime: controller.scheduledTime,
          }),
        );
      } catch (error) {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'supabase_keepalive',
            ok: false,
            error: error instanceof Error ? error.message : String(error),
            cron: controller.cron,
            scheduledTime: controller.scheduledTime,
          }),
        );
      }
    })();

    ctx.waitUntil(pingTask);
  },
};
