# Tech4Youth API

The Express API serves the React app with a local SQLite database. Node.js 22.5
or newer is required for the built-in `node:sqlite` module; Node may print an
experimental-module warning when the API starts.

From this directory, install dependencies and start the API:

```sh
npm install
npm run dev
```

The server listens on port `3000` by default. Set `PORT` to change it, and set
`CLIENT_ORIGIN` to a comma-separated list of allowed browser origins. The
default allowed origin is `http://localhost:5173`. SQLite creates
`data/tech4youth.sqlite` automatically; that directory is excluded from Git.

## Endpoints

- `GET /api/health` — API health check.
- `POST /api/auth/register` — JSON body `{ "name", "email", "password" }`.
- `POST /api/auth/login` — JSON body `{ "email", "password" }`.
- `GET /api/auth/me` — current account; requires `Authorization: Bearer YOUR_TOKEN`.
- `POST /api/auth/logout` — revoke the current token; requires the same header.

Registration and login return `{ "user", "token" }`. Passwords are stored as
scrypt hashes, and only hashes of the random bearer tokens are stored in the
database. Sessions expire after seven days.

Run the API tests with `npm test`.
