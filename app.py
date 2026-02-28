from flask import Flask, jsonify, request, session
import os, json, uuid
from werkzeug.security import generate_password_hash, check_password_hash

# SQLAlchemy for simple persistent asset storage
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.exc import IntegrityError

app = Flask(__name__, static_folder='.', static_url_path='')

# configure SQLite DB for assets
ROOT = os.path.dirname(__file__)
DB_FILE = os.path.join(ROOT, 'assets.db')
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///' + DB_FILE
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)

SECRETS_FILE = os.path.join(ROOT, 'secrets.json')
SESSION_KEY_FILE = os.path.join(ROOT, 'session.key')

# load or create session secret
def load_or_create_session_key():
    key = os.environ.get('SECRET_KEY')
    if key:
        return key
    if os.path.exists(SESSION_KEY_FILE):
        return open(SESSION_KEY_FILE,'r').read().strip()
    new = os.urandom(24).hex()
    try:
        with open(SESSION_KEY_FILE,'w') as f:
            f.write(new)
    except Exception:
        pass
    return new

app.secret_key = load_or_create_session_key()


def load_assets():
    # return all assets from the database
    try:
        rows = Asset.query.order_by(Asset.created_at.desc()).all()
        return [r.to_dict() for r in rows]
    except Exception:
        return []

def save_assets(items):
    # compatibility helper (not used by SQLAlchemy-backed endpoints)
    return


class Asset(db.Model):
    id = db.Column(db.String(64), primary_key=True)
    name = db.Column(db.String(200), nullable=False)
    type = db.Column(db.String(100), nullable=False)
    serial = db.Column(db.String(200))
    location = db.Column(db.String(200))
    status = db.Column(db.String(50), default='active')
    created_at = db.Column(db.String(50))

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'type': self.type,
            'serial': self.serial,
            'location': self.location,
            'status': self.status,
            'created_at': self.created_at
        }


class User(db.Model):
    username = db.Column(db.String(64), primary_key=True)
    password_hash = db.Column(db.String(200), nullable=False)
    role = db.Column(db.String(50), default='readonly')

    def to_dict(self):
        return {'user': self.username, 'role': self.role}


def migrate_users_to_db():
    """One-time migration: move users from secrets.json to database if not already done."""
    with app.app_context():
        if User.query.first():
            return  # Already migrated
        users = SECRETS.get('users', {})
        for name, entry in users.items():
            u = User(username=name, password_hash=entry.get('hash',''), role=entry.get('role','readonly'))
            db.session.add(u)
        db.session.commit()


def init_db():
    if not os.path.exists(DB_FILE):
        with app.app_context():
            db.create_all()
    # After DB init, run migration
    migrate_users_to_db()


def load_secrets():
    # secrets.json stores {'users': {username: {'hash':..., 'role':...}}}
    if os.path.exists(SECRETS_FILE):
        try:
            return json.load(open(SECRETS_FILE,'r',encoding='utf-8'))
        except Exception:
            pass
    # fallback: create from env or defaults
    user = os.environ.get('ADMIN_USER', 'admin')
    pwd = os.environ.get('ADMIN_PASS', 'password')
    h = generate_password_hash(pwd)
    obj = {'users': {user: {'hash': h, 'role':'admin'}}}
    try:
        json.dump(obj, open(SECRETS_FILE,'w',encoding='utf-8'), indent=2)
    except Exception:
        pass
    return obj


SECRETS = load_secrets()


@app.route('/api/assets', methods=['GET'])
def list_assets():
    # Support filtering by type, status, location via query params
    items = load_assets()
    filter_type = request.args.get('type')
    filter_status = request.args.get('status')
    filter_location = request.args.get('location')
    if filter_type:
        items = [a for a in items if a.get('type') == filter_type]
    if filter_status:
        items = [a for a in items if a.get('status') == filter_status]
    if filter_location:
        items = [a for a in items if a.get('location') == filter_location]
    items_sorted = sorted(items, key=lambda x: x.get('created_at',''), reverse=True)
    return jsonify(items_sorted)


@app.route('/api/assets/export', methods=['GET'])
def export_assets():
    if not require_login():
        return jsonify({'error':'unauthorized'}), 401
    fmt = request.args.get('format', 'json').lower()
    # apply same filters as list endpoint
    items = load_assets()
    filter_type = request.args.get('type')
    filter_status = request.args.get('status')
    filter_location = request.args.get('location')
    if filter_type:
        items = [a for a in items if a.get('type') == filter_type]
    if filter_status:
        items = [a for a in items if a.get('status') == filter_status]
    if filter_location:
        items = [a for a in items if a.get('location') == filter_location]
    items_sorted = sorted(items, key=lambda x: x.get('created_at',''), reverse=True)
    if fmt == 'csv':
        import csv
        from io import StringIO
        output = StringIO()
        if items_sorted:
            w = csv.DictWriter(output, fieldnames=items_sorted[0].keys())
            w.writeheader()
            w.writerows(items_sorted)
        from flask import Response
        return Response(output.getvalue(), mimetype='text/csv', headers={'Content-Disposition': 'attachment;filename=assets.csv'})
    else:
        from flask import Response
        return Response(json.dumps(items_sorted, indent=2), mimetype='application/json', headers={'Content-Disposition': 'attachment;filename=assets.json'})


@app.route('/api/reports/summary', methods=['GET'])
def report_summary():
    if not require_login():
        return jsonify({'error':'unauthorized'}), 401
    # produce simple aggregates
    items = load_assets()
    total = len(items)
    by_type = {}
    by_status = {}
    by_location = {}
    recent = sorted(items, key=lambda x: x.get('created_at',''), reverse=True)[:10]
    for it in items:
        by_type[it.get('type') or 'unknown'] = by_type.get(it.get('type') or 'unknown', 0) + 1
        by_status[it.get('status') or 'unknown'] = by_status.get(it.get('status') or 'unknown', 0) + 1
        by_location[it.get('location') or 'unknown'] = by_location.get(it.get('location') or 'unknown', 0) + 1
    return jsonify({'total': total, 'by_type': by_type, 'by_status': by_status, 'by_location': by_location, 'recent': recent})


@app.route('/api/login', methods=['POST'])
def api_login():
    data = request.get_json() or {}
    user = data.get('user')
    pw = data.get('pass')
    if not user or not pw:
        return jsonify({'error':'missing'}), 400
    u = User.query.get(user)
    if u and check_password_hash(u.password_hash, pw):
        session.clear()
        session['user'] = user
        session['role'] = u.role
        session['logged_in'] = True
        return jsonify({'ok':True, 'role': session['role']})
    return jsonify({'error':'unauthorized'}), 401


@app.route('/api/logout', methods=['POST'])
def api_logout():
    session.clear()
    return jsonify({'ok':True})


@app.route('/api/whoami', methods=['GET'])
def api_whoami():
    if not require_login():
        return jsonify({'error':'unauthorized'}), 401
    return jsonify({'user': session.get('user'), 'role': session.get('role')})


def require_login():
    return session.get('logged_in') and User.query.get(session.get('user')) is not None

def require_admin():
    return require_login() and session.get('role') == 'admin'


@app.route('/api/assets', methods=['POST'])
def add_asset():
    if not require_admin():
        return jsonify({'error':'unauthorized'}), 401
    data = request.get_json() or {}
    if not data.get('name') or not data.get('type'):
        return jsonify({'error':'name and type required'}), 400
    a = Asset(
        id=str(uuid.uuid4()),
        name=data.get('name'),
        type=data.get('type'),
        serial=data.get('serial'),
        location=data.get('location'),
        status=data.get('status','active'),
        created_at=data.get('created_at') or str(uuid.uuid1())
    )
    try:
        db.session.add(a)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({'error':'duplicate'}), 400
    return jsonify(a.to_dict()), 201


@app.route('/api/assets/<asset_id>', methods=['DELETE'])
def delete_asset(asset_id):
    if not require_admin():
        return jsonify({'error':'unauthorized'}), 401
    a = Asset.query.get(asset_id)
    if not a:
        return jsonify({'error':'notfound'}), 404
    db.session.delete(a)
    db.session.commit()
    return '', 204

# --- user management ------------------------------------------------

def save_users(users):
    data = {'users': users}
    with open(SECRETS_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2)


@app.route('/api/users', methods=['GET'])
def list_users():
    if not require_login():
        return jsonify({'error':'unauthorized'}), 401
    users = User.query.all()
    return jsonify([u.to_dict() for u in users])


@app.route('/api/users', methods=['POST'])
def add_user():
    if not require_admin():
        return jsonify({'error':'unauthorized'}), 401
    data = request.get_json() or {}
    name = data.get('user')
    pwd = data.get('pass')
    role = data.get('role', 'readonly')
    if not name or not pwd:
        return jsonify({'error':'missing'}), 400
    # password strength check
    if len(pwd) < 8 or pwd.isalpha() or pwd.isdigit():
        return jsonify({'error':'weak_password'}), 400
    if role not in ('admin', 'readonly'):
        return jsonify({'error':'bad_role'}), 400
    if User.query.get(name):
        return jsonify({'error':'exists'}), 400
    u = User(username=name, password_hash=generate_password_hash(pwd), role=role)
    db.session.add(u)
    db.session.commit()
    return jsonify({'ok':True}), 201


@app.route('/api/users/<username>', methods=['PUT'])
def change_user(username):
    if not require_admin():
        return jsonify({'error':'unauthorized'}), 401
    data = request.get_json() or {}
    pwd = data.get('pass')
    role = data.get('role')
    if not pwd and role is None:
        return jsonify({'error':'missing'}), 400
    u = User.query.get(username)
    if not u:
        return jsonify({'error':'notfound'}), 404
    if pwd:
        if len(pwd) < 8 or pwd.isalpha() or pwd.isdigit():
            return jsonify({'error':'weak_password'}), 400
        u.password_hash = generate_password_hash(pwd)
    if role:
        if role not in ('admin', 'readonly'):
            return jsonify({'error':'bad_role'}), 400
        u.role = role
    db.session.commit()
    return jsonify({'ok':True})


@app.route('/api/users/<username>', methods=['DELETE'])
def delete_user(username):
    if not require_admin():
        return jsonify({'error':'unauthorized'}), 401
    u = User.query.get(username)
    if not u:
        return jsonify({'error':'notfound'}), 404
    # prevent deleting last user
    if User.query.count() <= 1:
        return jsonify({'error':'cannot delete last user'}), 400
    db.session.delete(u)
    db.session.commit()
    return jsonify({'ok':True})


# Serve static files (index.html, styles.css, script.js, assets/*)
@app.route('/', defaults={'path': 'index.html'})
@app.route('/<path:path>')
def static_proxy(path):
    from flask import send_from_directory
    if path == '' or path == '/':
        path = 'index.html'
    return send_from_directory('.', path)


if __name__ == '__main__':
    # initialize DB and run
    init_db()
    app.run(host='0.0.0.0', port=8000, debug=True)
