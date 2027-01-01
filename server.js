const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 10000;
const publicDir = __dirname;

app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Health check
app.get('/health', (_req, res) => {
  res.status(200).send('CDIEA portfolio is running');
});

// Admin dashboard
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(publicDir, 'admin', 'index.html'));
});

app.get('/admin/', (_req, res) => {
  res.sendFile(path.join(publicDir, 'admin', 'index.html'));
});

// Static website files
app.use(express.static(publicDir, {
  extensions: ['html'],
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0
}));

// Main website fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`CDIEA portfolio listening on port ${PORT}`);
});
