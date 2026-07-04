const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { NxReactWebpackPlugin } = require('@nx/react/webpack-plugin');
const { join } = require('path');

module.exports = {
  output: {
    path: join(__dirname, '../../dist/apps/web'),
    clean: true,
  },
  devServer: {
    port: 4200,
    historyApiFallback: {
      index: '/index.html',
      disableDotRule: true,
      htmlAcceptHeaders: ['text/html', 'application/xhtml+xml'],
    },
    // Route frontend API calls to the correct backend service in local dev.
    // In production an API Gateway performs the same prefix-based routing.
    proxy: [
      {
        context: ['/api/auth'],
        target: 'http://localhost:3001',
        pathRewrite: { '^/api/auth': '' },
        changeOrigin: true,
      },
      {
        context: ['/api/tasks'],
        target: 'http://localhost:3002',
        pathRewrite: { '^/api/tasks': '' },
        changeOrigin: true,
      },
      {
        context: ['/api/users'],
        target: 'http://localhost:3003',
        pathRewrite: { '^/api/users': '' },
        changeOrigin: true,
      },
    ],
  },
  plugins: [
    new NxAppWebpackPlugin({
      tsConfig: './tsconfig.app.json',
      compiler: 'babel',
      main: './src/main.tsx',
      index: './src/index.html',
      baseHref: '/',
      assets: ['./src/favicon.ico', './src/assets'],
      styles: ['./src/styles.scss'],
      outputHashing: process.env['NODE_ENV'] === 'production' ? 'all' : 'none',
      optimization: process.env['NODE_ENV'] === 'production',
    }),
    new NxReactWebpackPlugin({
      // Uncomment this line if you don't want to use SVGR
      // See: https://react-svgr.com/
      // svgr: false
    }),
  ],
};
