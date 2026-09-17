module.exports = {
  apps: [
    {
      name: 'quotation-server',
      script: './server.js',
      cwd: 'D:/Quotation System/server',
      watch: false,
      autorestart: true,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        PORT: 7500
      }
    }
  ]
};
