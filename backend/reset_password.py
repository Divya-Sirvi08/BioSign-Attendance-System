from getpass import getpass
from main import SessionLocal, Teacher, password_hasher

username = input("Enter teacher username: ").strip()
password = getpass("Enter new password (minimum 10 characters): ")

if len(password) < 10:
    raise SystemExit("Password must contain at least 10 characters.")

with SessionLocal() as db:
    teacher = db.query(Teacher).filter_by(username=username).first()

    if not teacher:
        raise SystemExit("Teacher account not found.")

    teacher.password_hash = password_hasher.hash(password)
    db.commit()

print("Password reset successfully!")