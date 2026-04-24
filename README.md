# QuickClip

QuickClip is a fast, privacy-focused web app for sharing text, passwords, code snippets, and files between two devices instantly.

Live site: https://quickclip1.netlify.app/

## What it does

- Creates a temporary 6-character room code
- Connects two devices directly using WebRTC data channels
- Supports sharing:
  - Plain text
  - Passwords (masked/reveal toggle)
  - Code snippets
  - Files (up to 20MB)
- Syncs items between peers in real time
- Auto-expires rooms after 5 minutes of inactivity
- No sign-up, no database, and no permanent storage

## Tech stack

- Frontend: HTML, CSS, Vanilla JavaScript
- Real-time P2P transport: WebRTC via PeerJS
- Local dev server: Node.js + Express
- Hosting: Netlify (static publish from `public/`)

## Project structure

- `public/index.html` — UI markup
- `public/style.css` — styling and responsive design
- `public/app.js` — app logic, peer connection, item sharing
- `server.js` — local static server for development
- `netlify.toml` — Netlify publish settings, headers, SPA redirect

## Run locally

### Requirements

- Node.js 18+ (recommended)
- npm

### Steps

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the local server:
   ```bash
   npm start
   ```
3. Open:
   - http://localhost:3000

Optional custom port:
```bash
PORT=4000 npm start
```

## Development notes

- The app is static on Netlify; `server.js` is only for local development.
- Room IDs are prefixed internally to avoid collisions.
- If room creation collides, the app asks to retry.
- Clipboard operations require a secure context (`https` on production).

## Deployment (Netlify)

This project is already configured with `netlify.toml`:

- Publish directory: `public`
- Security headers included
- SPA fallback redirect to `index.html`

To deploy manually:

1. Push code to GitHub
2. Connect the repository in Netlify
3. Build settings:
   - Build command: *(none)*
   - Publish directory: `public`

## Security and privacy

- Data is shared peer-to-peer between connected devices.
- No user accounts.
- No backend persistence in this project.
- Rooms expire automatically, and local room state is cleared.

## Limitations

- Works best with two active devices online at the same time.
- Large file transfers depend on browser/device/network constraints.
- WebRTC connectivity can be affected by strict corporate/firewalled networks.

## Scripts

- `npm start` — run local server
- `npm run dev` — same as start

## License

No license file is currently included. Add one if you plan to open-source publicly.
