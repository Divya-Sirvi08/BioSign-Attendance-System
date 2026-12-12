from getpass import getpass
from main import SessionLocal, Teacher, password_hasher

username = input('Teacher username: ').strip()
password = getpass('Teacher password (minimum 10 characters): ')
if not username or len(password) < 10:
    raise SystemExit('Username required and password must be at least 10 characters')
with SessionLocal() as db:
    if db.query(Teacher).filter_by(username=username).first():
        raise SystemExit('Username already exists')
    db.add(Teacher(username=username, password_hash=password_hasher.hash(password)))
    db.commit()
print('Teacher account created')
