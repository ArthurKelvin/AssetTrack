# AssetTrack — Landing Page

This is a simple static landing page for an internal IT Asset Management platform.

**Default administrator:** `admin` / `password` (unless overridden via `ADMIN_USER`/`ADMIN_PASS` before first run).  You can change or add users in the Admin UI.

Important: This repository contains internal infrastructure and must not be published externally.

To preview locally:

```powershell
cd "c:/Users/kelvin.LABDEPT/OneDrive - Smart Workplace/Desktop/IT Asset/landing-page"
pip install -r requirements.txt
python app.py

# then open http://localhost:8000 in your browser
```

To request access or report issues, contact the IT asset team (internal only).

Admin UI
- After the server is running, open http://localhost:8000 and visit the "Admin" section.
- Use the form to add assets; the admin list allows deletion.
- The Admin section also provides a "Users" area where you can add new usernames, change passwords, or delete users. (At least one user must remain.)

Dashboard & Notifications
 - The main dashboard (visible to all logged‑in users) displays asset statistics in cards and supports filtering by type, status, and location.
 - Actions such as login/logout, adding or deleting assets/users trigger a temporary notification banner with a sliding/fading animation for immediate feedback.

Security
- The app uses server-side sessions (Flask session cookies) for authentication; credentials are not stored in the browser.
- User credentials are stored hashed in the SQLite database (table: `user`), with automatic migration from the legacy `secrets.json` file if needed.
- The default user (`admin` / `password`) is created on first run; you can override this with `ADMIN_USER`/`ADMIN_PASS` environment variables.
- Roles: `admin` users can modify assets and manage users; `readonly` users can only view the dashboard.
- Passwords must be at least 8 characters and include both letters and numbers. Weak passwords are rejected by the server.
- Session signing key is persisted in `session.key` or can be set via `SECRET_KEY` env var.

Running with HTTPS (dev)
- For quick internal HTTPS testing I can create a self-signed certificate and a small wrapper to run Flask with SSL. Do you want me to add that now?
Running with HTTPS (dev)
- To generate a self-signed certificate (creates `cert.pem` and `key.pem`):

```powershell
cd "C:\Users\kelvin.LABDEPT\OneDrive - Smart Workplace\Desktop\IT Asset\landing-page"
pip install -r requirements.txt
python generate_cert.py
```

- To run the app over HTTPS on port 8443:

```powershell
python run_https.py
```

- Then open https://localhost:8443 in your browser (you will see a browser warning for a self-signed certificate; accept the risk for internal testing).

Database & Filtering
- Assets are now persisted in a local SQLite database file `assets.db` using SQLAlchemy. This keeps state reliably between server restarts and enables simple reporting and filtering.
- Users are also stored in the database (migrated automatically from `secrets.json` on first run). User authentication and role management now use database lookups.
- Advanced filtering is available via query parameters: `/api/assets?type=HP&status=active&location=Office`
- The dashboard includes filter buttons for quick filtering by asset status and **Export** buttons to download all or filtered assets in JSON or CSV format.
- API endpoints support filtering and export:
  - `GET /api/assets?type=X&status=Y&location=Z` — filtered listing
  - `GET /api/assets/export?format=json` — export as JSON
  - `GET /api/assets/export?format=csv` — export as CSV

Tests
- A test scaffold is provided at `tests/test_api.py` which exercises login, asset CRUD, filtering, export, and user management.
- Additional UI tests using Selenium are at `tests/test_ui.py` for browser automation testing.
- Run tests with:

```powershell
pip install -r requirements.txt
pytest -q
```

Production HTTPS
- For production use, run the app behind a proper WSGI server (e.g. `gunicorn` or `waitress`) and terminate TLS at a reverse proxy (nginx, Apache, or cloud LB). The included `run_https.py` is intended for local testing only and uses a PEM certificate/key pair.
