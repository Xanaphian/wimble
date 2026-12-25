const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Uydurma kişiler ve fotoğrafları yalnızca önizlemeye girer, yayındaki uygulamaya paketlenmez.
if (process.env.EXPO_PUBLIC_DEMO !== '1') {
  config.resolver.resolveRequest = (context, name, platform) =>
    name.startsWith('@/demo/') ? { type: 'empty' } : context.resolveRequest(context, name, platform);
}

module.exports = config;
