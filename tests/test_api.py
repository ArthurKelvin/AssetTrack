import requests
import time
import json

BASE = 'http://127.0.0.1:8000'


def test_list_assets():
    r = requests.get(BASE + '/api/assets')
    assert r.status_code == 200


def test_login_and_crud():
    s = requests.Session()
    # ensure unauthorized whoami
    r = s.get(BASE + '/api/whoami')
    assert r.status_code == 401

    # login
    r = s.post(BASE + '/api/login', json={'user':'admin','pass':'password'})
    assert r.status_code == 200
    # create asset
    payload = {'name':'Test Device','type':'TestType','serial':'T123'}
    r = s.post(BASE + '/api/assets', json=payload)
    assert r.status_code == 201
    asset = r.json()
    aid = asset['id']
    # delete asset
    r = s.delete(BASE + f'/api/assets/{aid}')
    assert r.status_code == 204


def test_asset_filtering():
    s = requests.Session()
    s.post(BASE + '/api/login', json={'user':'admin','pass':'password'})
    # Create assets with different types/statuses
    s.post(BASE + '/api/assets', json={'name':'PC1','type':'HP','location':'Office','status':'active'})
    s.post(BASE + '/api/assets', json={'name':'PC2','type':'Dell','location':'Lab','status':'maintenance'})
    # Test filtering
    r = s.get(BASE + '/api/assets?type=HP')
    assert r.status_code == 200
    data = r.json()
    assert all(a['type'] == 'HP' for a in data)
    r = s.get(BASE + '/api/assets?status=maintenance')
    assert r.status_code == 200
    data = r.json()
    assert all(a['status'] == 'maintenance' for a in data)


def test_asset_export_json():
    s = requests.Session()
    s.post(BASE + '/api/login', json={'user':'admin','pass':'password'})
    r = s.get(BASE + '/api/assets/export?format=json')
    assert r.status_code == 200
    assert r.headers.get('Content-Disposition') == 'attachment;filename=assets.json'
    data = r.json()
    assert isinstance(data, list)


def test_asset_export_csv():
    s = requests.Session()
    s.post(BASE + '/api/login', json={'user':'admin','pass':'password'})
    r = s.get(BASE + '/api/assets/export?format=csv')
    assert r.status_code == 200
    assert 'csv' in r.headers.get('Content-Disposition', '')
    assert 'id,name' in r.text


def test_user_management():
    import time
    s = requests.Session()
    s.post(BASE + '/api/login', json={'user':'admin','pass':'password'})
    # List users (should include migrated users)
    r = s.get(BASE + '/api/users')
    assert r.status_code == 200
    users = r.json()
    assert len(users) >= 1
    # Add new user with unique name
    unique_user = f'testuser{int(time.time())}'
    r = s.post(BASE + '/api/users', json={'user':unique_user,'pass':'testpass123','role':'readonly'})
    assert r.status_code == 201
    # Verify new user is in list
    r = s.get(BASE + '/api/users')
    users = r.json()
    usernames = [u['user'] for u in users]
    assert unique_user in usernames
