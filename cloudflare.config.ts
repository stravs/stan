import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from '@astrojs/cloudflare/entrypoints/server' with { type: 'cf-worker' };

const recipient = 'stravs.a@gmail.com';

export default defineConfig({
  worker: {
    name: 'stan',
    compatibilityDate: '2026-12-17',
    entrypoint,
    env: {
      ASSETS: bindings.assets(),
      EMAIL: bindings.sendEmail({ destinationAddress: recipient }),
      RECIPIENT: bindings.text(recipient),
      SENDER: bindings.text(process.env.MAIL_FROM || 'anze@kompozitor.si'),
      SEND_LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 5, period: 60 } }),
    },
    observability: { enabled: true },
  },
});
