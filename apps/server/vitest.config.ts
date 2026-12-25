import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://wimble:wimble@localhost:5432/wimble_test',
      UPLOAD_DIR: '/tmp/wimble-test-uploads',
      // Testlerde ses sunucusu yok; istekler hemen reddedilsin.
      LIVEKIT_URL: 'ws://127.0.0.1:9',
    },
  },
});
