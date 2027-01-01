const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);

// `BLOODSTAT_URL=http://localhost:7777 npm run web` passes the addresses of Bloodstat on, so that the panel
// has the same origin as the API while you work on it. serve.mjs does the same for the finished panel.
if (process.env.BLOODSTAT_URL) {
  const target = new URL(process.env.BLOODSTAT_URL);
  const before = config.server.enhanceMiddleware;
  config.server.enhanceMiddleware = (middleware, server) => {
    const next = before ? before(middleware, server) : middleware;
    return (req, res, done) => {
      const path = req.url.split(/[?#]/, 1)[0];
      // These are for the tools of Expo itself.
      if (/^\/(symbolicate|open-stack-frame|open-url|reset-transform-cache|_expo)(\/|$)/.test(path)) return next(req, res, done);
      import('./serve.mjs').then(({ isPage, pass }) => (isPage(req.method, path) ? next(req, res, done) : pass(req, res, target)), done);
    };
  };
}

module.exports = withUniwindConfig(config, {
  cssEntryFile: './global.css',
  dtsFile: './uniwind-types.d.ts',
  // The other looks of PanelUI, for the page Settings. A change here needs a restart of the server.
  extraThemes: ['moon', 'moon-dark', 'grass', 'grass-dark'],
});
