# Contact Me

The address book runs on GitHub Pages. Contacts are stored in the visitor’s browser and can be exported as vCards. The public contact form prepares an email draft for the visitor to review and send.

Run the static app with `python3 -m http.server 8000` and open `http://localhost:8000`.

## Express message delivery

Run `npm ci`, set `MONGODB_URI` in the server environment, then run `node app.js`. The server uses `PORT` or 3000. It enables direct delivery on pages it serves with a database configured. Messages use the existing MongoDB collection and schema. A failed delivery leaves the draft available for email.
