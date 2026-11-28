const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '16kb' }));
app.use(express.json({ limit: '16kb' }));
app.use('/public', express.static(path.join(__dirname, 'public')));
app.get('/index.css', (_req, res) => res.sendFile(path.join(__dirname, 'public/index.css')));
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
mongoose.set('strictQuery', true);
// Preserve the existing collection and field name used by older messages.
const Contact =
  mongoose.models.contact ||
  mongoose.model('contact', new mongoose.Schema({ name: String, email: String, messege: String }));
let connecting = null;
function connect() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connecting)
    connecting = mongoose
      .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
      .finally(() => {
        connecting = null;
      });
  return connecting;
}
app.get(['/', '/index.html'], (_req, res) =>
  res
    .type('html')
    .send(
      process.env.MONGODB_URI
        ? page.replace('data-delivery="email"', 'data-delivery="server"')
        : page,
    ),
);
app.get('/index2.html', (_req, res) => res.redirect('./#message'));
app.post(['/', '/api/messages'], async (req, res) => {
  const body = req.body || {};
  const fields = ['name', 'email', 'messege'].map((k) =>
    typeof body[k] === 'string' ? body[k].trim() : '',
  );
  const [name, email, messege] = fields;
  if (
    !name ||
    name.length > 120 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !messege ||
    messege.length > 2000
  ) {
    res.status(400).json({ error: 'Enter a valid name, email and message.' });
    return;
  }
  if (!process.env.MONGODB_URI) {
    res.status(503).json({ error: 'Direct delivery is unavailable.' });
    return;
  }
  try {
    await connect();
    await Contact.create({ name, email, messege });
    if (req.path === '/') res.redirect(303, './#message');
    else res.status(201).json({ saved: true });
  } catch {
    res.status(503).json({ error: 'Direct delivery is unavailable.' });
  }
});
if (require.main === module) app.listen(process.env.PORT || 3000);
module.exports = app;
