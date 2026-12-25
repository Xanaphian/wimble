import { resolve } from 'node:path';

const env = process.env;
export const isProduction = env.NODE_ENV === 'production';

function required(name: string, devDefault: string): string {
  const value = env[name];
  if (value) return value;
  if (isProduction) throw new Error(`${name} tanımlı değil`);
  return devDefault;
}

export const config = {
  databaseUrl: required('DATABASE_URL', 'postgres://wimble:wimble@localhost:5432/wimble'),
  port: Number(env.PORT ?? 4000),
  uploadDir: resolve(env.UPLOAD_DIR ?? './uploads'),
  corsOrigins: (env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  livekit: {
    url: required('LIVEKIT_URL', 'ws://localhost:7880'),
    apiKey: required('LIVEKIT_API_KEY', 'devkey'),
    apiSecret: required('LIVEKIT_API_SECRET', 'secret'),
  },
};
