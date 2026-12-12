import os, uuid
from datetime import datetime, timedelta, timezone
import secrets, io, math
from pathlib import Path
from typing import Optional
import jwt
from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from pwdlib import PasswordHash
from sqlalchemy import create_engine, Column, Integer, String, ForeignKey, UniqueConstraint, func, DateTime, Float, Text, Boolean, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session

load_dotenv()
DATABASE_URL = os.getenv('DATABASE_URL')
JWT_SECRET = os.getenv('JWT_SECRET')
if not DATABASE_URL or not JWT_SECRET or JWT_SECRET == 'REPLACE_WITH_A_LONG_RANDOM_SECRET':
    raise RuntimeError('Configure DATABASE_URL and JWT_SECRET in backend/.env')
engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()
photos = Path(__file__).parent / 'uploads'
photos.mkdir(exist_ok=True)

class Teacher(Base):
    __tablename__ = 'teachers'
    id = Column(Integer, primary_key=True)
    username = Column(String(80), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)

class SchoolClass(Base):
    __tablename__ = 'classes'
    subject = Column(String(150), nullable=True)
    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)
    teacher_id = Column(Integer, ForeignKey('teachers.id'), nullable=False)

class Student(Base):
    __tablename__ = 'students'
    id = Column(Integer, primary_key=True)
    class_id = Column(Integer, ForeignKey('classes.id'), nullable=False)
    roll_number = Column(String(50), nullable=False)
    name = Column(String(150), nullable=False)
    photo_filename = Column(String(100), nullable=True)
    archived = Column(Boolean, nullable=False, default=False)
    gesture = Column(String(20), nullable=True)
    __table_args__ = (UniqueConstraint('class_id', 'roll_number', name='unique_class_roll'),)

class AttendanceSession(Base):
    __tablename__ = 'attendance_sessions'
    id = Column(Integer, primary_key=True)
    class_id = Column(Integer, ForeignKey('classes.id'), nullable=False)
    teacher_id = Column(Integer, ForeignKey('teachers.id'), nullable=False)
    code = Column(String(6), unique=True, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    radius_m = Column(Integer, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    location_accuracy_m = Column(Float, nullable=False)
    face_count = Column(Integer, nullable=False)
    image_filename = Column(String(100), nullable=False)
    status = Column(String(20), nullable=False, default='active')
    person_count = Column(Integer, nullable=True)
    confirmed_count = Column(Integer, nullable=True)
    detection_method = Column(String(80), nullable=True)
    annotated_filename = Column(String(100), nullable=True)

class HeadcountAudit(Base):
    __tablename__ = 'headcount_audit'
    id = Column(Integer, primary_key=True)
    session_id = Column(Integer, ForeignKey('attendance_sessions.id'), nullable=False)
    teacher_id = Column(Integer, ForeignKey('teachers.id'), nullable=False)
    previous_count = Column(Integer, nullable=True)
    confirmed_count = Column(Integer, nullable=False)
    reason = Column(Text, nullable=False)
    recorded_at = Column(DateTime(timezone=True), nullable=False)


class AttendanceRecord(Base):
    __tablename__ = 'attendance_records'
    id = Column(Integer, primary_key=True)
    session_id = Column(Integer, ForeignKey('attendance_sessions.id'), nullable=False)
    student_id = Column(Integer, ForeignKey('students.id'), nullable=False)
    status = Column(String(20), nullable=False, default='submitted')
    submitted_at = Column(DateTime(timezone=True), nullable=False)
    __table_args__ = (UniqueConstraint('session_id', 'student_id', name='unique_attendance_submission'),)

class AttendanceDecision(Base):
    __tablename__ = 'attendance_decisions'
    id = Column(Integer, primary_key=True)
    session_id = Column(Integer, ForeignKey('attendance_sessions.id'), nullable=False)
    student_id = Column(Integer, ForeignKey('students.id'), nullable=False)
    final_status = Column(String(20), nullable=False)
    decided_by = Column(Integer, ForeignKey('teachers.id'), nullable=False)
    decided_at = Column(DateTime(timezone=True), nullable=False)
    __table_args__ = (UniqueConstraint('session_id', 'student_id', name='unique_final_attendance'),)

class AttendanceDecisionAudit(Base):
    __tablename__ = 'attendance_decision_audit'
    id = Column(Integer, primary_key=True)
    session_id = Column(Integer, ForeignKey('attendance_sessions.id'), nullable=False)
    student_id = Column(Integer, ForeignKey('students.id'), nullable=False)
    teacher_id = Column(Integer, ForeignKey('teachers.id'), nullable=False)
    previous_status = Column(String(20), nullable=True)
    new_status = Column(String(20), nullable=False)
    reason = Column(Text, nullable=False)
    changed_at = Column(DateTime(timezone=True), nullable=False)

class VerificationAttempt(Base):
    __tablename__ = 'verification_attempts'
    id = Column(Integer, primary_key=True)
    nonce = Column(String(64), unique=True, nullable=False)
    session_id = Column(Integer, ForeignKey('attendance_sessions.id'), nullable=False)
    student_id = Column(Integer, ForeignKey('students.id'), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    gesture_streak = Column(Integer, nullable=False, default=0)
    completed = Column(Boolean, nullable=False, default=False)
    consumed = Column(Boolean, nullable=False, default=False)

Base.metadata.create_all(bind=engine)
with engine.begin() as conn:
    if 'subject' not in {c['name'] for c in inspect(conn).get_columns('classes')}:
        conn.execute(text('ALTER TABLE classes ADD COLUMN subject VARCHAR(150)'))
# Additive migration for databases created by the original Phase 2 project.
with engine.begin() as conn:
    columns = {c['name'] for c in inspect(conn).get_columns('attendance_sessions')}
    for col, typ in [('person_count','INTEGER'), ('confirmed_count','INTEGER'),
                     ('detection_method','VARCHAR(80)'), ('annotated_filename','VARCHAR(100)')]:
        if col not in columns:
            conn.execute(text(f'ALTER TABLE attendance_sessions ADD COLUMN {col} {typ}'))
# Additive migration: keep existing student records and uploaded reference photos.
with engine.begin() as conn:
    student_columns = {c['name'] for c in inspect(conn).get_columns('students')}
    if 'archived' not in student_columns:
        conn.execute(text('ALTER TABLE students ADD COLUMN archived BOOLEAN NOT NULL DEFAULT 0'))
    if 'gesture' not in student_columns:
        conn.execute(text('ALTER TABLE students ADD COLUMN gesture VARCHAR(20)'))
app = FastAPI(title='BioSign Attendance API')
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
        "http://localhost:3000"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)
app.mount('/uploads', StaticFiles(directory=str(photos)), name='uploads')
security = HTTPBearer()
password_hasher = PasswordHash.recommended()

class LoginRequest(BaseModel):
    username: str
    password: str

class ClassRequest(BaseModel):
    name: str
    subject: str = ""

def get_db():
    with SessionLocal() as db:
        yield db

def current_teacher(credentials: HTTPAuthorizationCredentials = Depends(security), db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=['HS256'])
        teacher_id = int(payload['sub'])
    except (jwt.PyJWTError, ValueError, KeyError):
        raise HTTPException(401, 'Invalid or expired token')
    teacher = db.get(Teacher, teacher_id)
    if not teacher:
        raise HTTPException(401, 'Teacher not found')
    return teacher

@app.post('/api/login')
def login(data: LoginRequest, db: Session = Depends(get_db)):
    teacher = db.query(Teacher).filter_by(username=data.username).first()
    if not teacher or not password_hasher.verify(data.password, teacher.password_hash):
        raise HTTPException(401, 'Invalid credentials')
    token = jwt.encode({'sub': str(teacher.id), 'exp': datetime.now(timezone.utc) + timedelta(hours=8)}, JWT_SECRET, algorithm='HS256')
    return {'access_token': token, 'username': teacher.username}

@app.get('/api/classes')
def classes(teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    rows = db.query(SchoolClass).filter_by(teacher_id=teacher.id).all()
    return [{'id': c.id, 'name': c.name, 'subject': c.subject, 'student_count': db.query(Student).filter_by(class_id=c.id, archived=False).count()} for c in rows]

@app.post('/api/classes')
def add_class(data: ClassRequest, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    if not data.name.strip():
        raise HTTPException(400, 'Class name required')
    c = SchoolClass(name=data.name.strip(), subject=data.subject.strip()[:150], teacher_id=teacher.id)
    db.add(c); db.commit(); db.refresh(c)
    return {'id': c.id, 'name': c.name}

def owned_class(class_id: int, teacher: Teacher, db: Session):
    c = db.query(SchoolClass).filter_by(id=class_id, teacher_id=teacher.id).first()
    if not c:
        raise HTTPException(404, 'Class not found')
    return c

class SubjectRequest(BaseModel):
    subject: str

@app.patch('/api/classes/{class_id}/subject')
def update_subject(class_id: int, data: SubjectRequest, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    c = owned_class(class_id, teacher, db)
    c.subject = data.subject.strip()[:150]
    db.commit()
    return {'subject': c.subject}

GESTURES = {'v_sign': 'V sign', 'fist': 'Fist', 'thumbs_up': 'Thumbs up', 'open_palm': 'Open palm'}

def valid_gesture(value):
    if value not in GESTURES:
        raise HTTPException(400, 'Select a registered gesture')
    return value

@app.get('/api/classes/{class_id}/students')
def students(class_id: int, include_archived: bool = False, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    query = db.query(Student).filter_by(class_id=class_id)
    if not include_archived:
        query = query.filter_by(archived=False)
    return [{'id': s.id, 'roll_number': s.roll_number, 'name': s.name, 'archived': bool(s.archived), 'gesture': s.gesture, 'photo_url': f'/uploads/{s.photo_filename}' if s.photo_filename else None} for s in query.order_by(Student.roll_number).all()]

@app.post('/api/classes/{class_id}/students')
async def add_student(class_id: int, roll_number: str = Form(...), name: str = Form(...), gesture: str = Form(...), photo: Optional[UploadFile] = File(None), teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    if not roll_number.strip() or not name.strip():
        raise HTTPException(400, 'Name and roll number required')
    if db.query(Student).filter_by(class_id=class_id, roll_number=roll_number.strip()).first():
        raise HTTPException(409, 'Roll number already exists in class')
    filename = None
    if photo and photo.filename:
        data = await photo.read(3 * 1024 * 1024 + 1)
        if len(data) > 3 * 1024 * 1024:
            raise HTTPException(400, 'Photo must be under 3 MB')
        from PIL import Image, UnidentifiedImageError
        import io
        try:
            im = Image.open(io.BytesIO(data)); im.verify()
            im = Image.open(io.BytesIO(data)).convert('RGB')
            if im.width * im.height > 20_000_000:
                raise ValueError('Image too large')
        except (UnidentifiedImageError, ValueError, OSError):
            raise HTTPException(400, 'Invalid image')
        filename = uuid.uuid4().hex + '.jpg'
        im.thumbnail((800, 800)); im.save(photos / filename, 'JPEG', quality=85)
    s = Student(class_id=class_id, roll_number=roll_number.strip(), name=name.strip(), photo_filename=filename, gesture=valid_gesture(gesture))
    db.add(s); db.commit(); db.refresh(s)
    return {'id': s.id, 'name': s.name}



def owned_student(class_id: int, student_id: int, teacher: Teacher, db: Session):
    owned_class(class_id, teacher, db)
    student = db.query(Student).filter_by(id=student_id, class_id=class_id).first()
    if not student:
        raise HTTPException(404, 'Student not found in this class')
    return student


@app.patch('/api/classes/{class_id}/students/{student_id}')
async def edit_student(class_id: int, student_id: int, roll_number: str = Form(...),
                       name: str = Form(...), gesture: str = Form(...), photo: Optional[UploadFile] = File(None),
                       teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    student = owned_student(class_id, student_id, teacher, db)
    roll_number, name = roll_number.strip(), name.strip()
    if not roll_number or not name:
        raise HTTPException(400, 'Name and roll number required')
    if len(roll_number) > 50 or len(name) > 150:
        raise HTTPException(400, 'Name or roll number too long')
    duplicate = db.query(Student).filter_by(class_id=class_id, roll_number=roll_number).first()
    if duplicate and duplicate.id != student_id:
        raise HTTPException(409, 'Roll number already exists in class')
    new_filename = None
    if photo and photo.filename:
        data = await photo.read(3 * 1024 * 1024 + 1)
        if len(data) > 3 * 1024 * 1024:
            raise HTTPException(400, 'Photo must be under 3 MB')
        from PIL import Image, UnidentifiedImageError
        try:
            im = Image.open(io.BytesIO(data)); im.verify()
            im = Image.open(io.BytesIO(data)).convert('RGB')
            if im.width * im.height > 20_000_000:
                raise ValueError('Image too large')
        except (UnidentifiedImageError, ValueError, OSError):
            raise HTTPException(400, 'Invalid image')
        new_filename = uuid.uuid4().hex + '.jpg'
        im.thumbnail((800, 800))
        im.save(photos / new_filename, 'JPEG', quality=85)
    old_filename = student.photo_filename
    student.roll_number, student.name, student.gesture = roll_number, name, valid_gesture(gesture)
    if new_filename:
        student.photo_filename = new_filename
    try:
        db.commit()
    except Exception:
        db.rollback()
        if new_filename:
            (photos / new_filename).unlink(missing_ok=True)
        raise
    if new_filename and old_filename:
        (photos / old_filename).unlink(missing_ok=True)
    return {'id': student.id, 'name': student.name, 'roll_number': student.roll_number, 'gesture': student.gesture,
            'photo_url': f'/uploads/{student.photo_filename}' if student.photo_filename else None}


@app.post('/api/classes/{class_id}/students/{student_id}/archive')
def archive_student(class_id: int, student_id: int, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    student = owned_student(class_id, student_id, teacher, db)
    student.archived = True
    db.commit()
    return {'message': 'Student archived; reference photograph and record preserved'}


@app.post('/api/classes/{class_id}/students/{student_id}/restore')
def restore_student(class_id: int, student_id: int, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    student = owned_student(class_id, student_id, teacher, db)
    student.archived = False
    db.commit()
    return {'message': 'Student restored to active roster'}


@app.delete('/api/classes/{class_id}/students/{student_id}')
def delete_student(class_id: int, student_id: int, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    student = owned_student(class_id, student_id, teacher, db)
    # Do not delete students referenced by future attendance/verification records.
    for table in inspect(engine).get_table_names():
        if table == 'students':
            continue
        for fk in inspect(engine).get_foreign_keys(table):
            if fk.get('referred_table') == 'students' and 'id' in fk.get('referred_columns', []):
                cols = fk.get('constrained_columns', [])
                if len(cols) == 1:
                    column = cols[0]
                    if not column.replace('_', '').isalnum():
                        continue
                    if not table.replace('_', '').isalnum():
                        continue
                    linked = db.execute(text(f'SELECT 1 FROM {table} WHERE {column} = :id LIMIT 1'), {'id': student_id}).first()
                    if linked:
                        raise HTTPException(409, 'Student has linked records; archive instead of deleting')
    filename = student.photo_filename
    db.delete(student)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(409, 'Student has linked records; archive instead of deleting')
    if filename:
        (photos / filename).unlink(missing_ok=True)
    return {'message': 'Student permanently deleted'}


# Phase 2: teacher-controlled attendance sessions and classroom headcount.
# Location is provided by the teacher device; browser geolocation requires HTTPS on remote phones.
class SessionResponse(BaseModel):
    id: int
    class_id: int
    code: str
    created_at: str
    expires_at: str
    radius_m: int
    face_count: int
    image_url: str
    status: str
    estimated_headcount: int = 0
    person_count: Optional[int] = None
    confirmed_count: Optional[int] = None
    detection_method: Optional[str] = None
    annotated_image_url: Optional[str] = None

class ConfirmHeadcount(BaseModel):
    count: int
    reason: str


def serialize_session(session):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    expired = session.expires_at.replace(tzinfo=None) <= now
    return dict(id=session.id, class_id=session.class_id, code=session.code,
                created_at=session.created_at.isoformat()+'Z', expires_at=session.expires_at.isoformat()+'Z',
                radius_m=session.radius_m, face_count=session.face_count,
                person_count=session.person_count, estimated_headcount=max(session.face_count or 0, session.person_count or 0), confirmed_count=session.confirmed_count,
                detection_method=session.detection_method,
                annotated_image_url=(f'/uploads/{session.annotated_filename}' if session.annotated_filename else None),
                image_url=f'/uploads/{session.image_filename}',
                status='finalized' if session.status == 'finalized' else ('closed' if session.status == 'closed' else ('expired' if expired else 'active')))

@app.post('/api/classes/{class_id}/sessions', response_model=SessionResponse)
async def create_session(class_id: int, image: UploadFile = File(...), duration_minutes: int = Form(...),
                         radius_m: int = Form(...), latitude: float = Form(...), longitude: float = Form(...),
                         location_accuracy_m: float = Form(...),
                         teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    if duration_minutes not in (2, 5, 10, 15, 30):
        raise HTTPException(400, 'Choose a supported expiry duration')
    if radius_m not in (300, 400, 500, 600):
        raise HTTPException(400, 'Choose a supported radius')
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise HTTPException(400, 'Invalid coordinates')
    if not (0 <= location_accuracy_m <= 1000):
        raise HTTPException(400, 'Invalid location accuracy')
    if location_accuracy_m > radius_m:
        raise HTTPException(400, 'Teacher location is less accurate than selected radius; try again or increase radius')
    content = await image.read(8 * 1024 * 1024 + 1)
    if len(content) > 8 * 1024 * 1024:
        raise HTTPException(400, 'Photograph must be 8 MB or smaller')
    from PIL import Image, UnidentifiedImageError, ImageOps
    try:
        im = Image.open(io.BytesIO(content))
        im.verify()
        im = Image.open(io.BytesIO(content))
        if im.width * im.height > 20_000_000:
            raise ValueError('Image dimensions too large')
        im = ImageOps.exif_transpose(im).convert('RGB')
        im.thumbnail((1600, 1600))
    except (UnidentifiedImageError, ValueError, OSError):
        raise HTTPException(400, 'Invalid image')
    try:
        from headcount import detect_headcount
        result = detect_headcount(im)
        count = result['face_count']
    except ImportError as exc:
        raise HTTPException(503, f'Detector dependencies missing: {exc}')
    except Exception as exc:
        raise HTTPException(503, f'Headcount detection failed: {exc}')
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    filename = uuid.uuid4().hex + '.jpg'
    im.save(photos / filename, 'JPEG', quality=85)
    annotated_filename = uuid.uuid4().hex + '.jpg'
    result['annotated'].save(photos / annotated_filename, 'JPEG', quality=88)
    code = None
    for _ in range(20):
        candidate = f'{secrets.randbelow(1000000):06d}'
        existing = db.query(AttendanceSession).filter_by(code=candidate).first()
        if not existing:
            code = candidate
            break
    if code is None:
        (photos / filename).unlink(missing_ok=True)
        (photos / annotated_filename).unlink(missing_ok=True)
        raise HTTPException(503, 'Could not allocate a unique code')
    row = AttendanceSession(class_id=class_id, teacher_id=teacher.id, code=code,
                            created_at=now, expires_at=now+timedelta(minutes=duration_minutes),
                            radius_m=radius_m, latitude=latitude, longitude=longitude,
                            location_accuracy_m=location_accuracy_m,
                            face_count=count, person_count=result['person_count'],
                            detection_method=result['method'], annotated_filename=annotated_filename,
                            image_filename=filename, status='active')
    try:
        db.add(row); db.commit(); db.refresh(row)
    except Exception:
        db.rollback(); (photos / filename).unlink(missing_ok=True); (photos / annotated_filename).unlink(missing_ok=True)
        raise
    return serialize_session(row)

@app.get('/api/classes/{class_id}/sessions', response_model=list[SessionResponse])
def list_sessions(class_id: int, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    rows = db.query(AttendanceSession).filter_by(class_id=class_id, teacher_id=teacher.id).order_by(AttendanceSession.id.desc()).all()
    return [serialize_session(row) for row in rows]

@app.post('/api/classes/{class_id}/sessions/{session_id}/close', response_model=SessionResponse)
def close_session(class_id: int, session_id: int, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    row = db.query(AttendanceSession).filter_by(id=session_id, class_id=class_id, teacher_id=teacher.id).first()
    if row is None:
        raise HTTPException(404, 'Session not found')
    if row.status == 'finalized': raise HTTPException(409, 'Session already finalized')
    row.status = 'closed'; db.commit(); db.refresh(row)
    return serialize_session(row)

@app.post('/api/classes/{class_id}/sessions/{session_id}/headcount', response_model=SessionResponse)
def confirm_headcount(class_id: int, session_id: int, data: ConfirmHeadcount,
                      teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    row = db.query(AttendanceSession).filter_by(id=session_id, class_id=class_id, teacher_id=teacher.id).first()
    if row is None:
        raise HTTPException(404, 'Session not found')
    ensure_editable(row, db)
    if not (0 <= data.count <= 500):
        raise HTTPException(400, 'Headcount must be between 0 and 500')
    reason = data.reason.strip()
    if len(reason) < 5 or len(reason) > 500:
        raise HTTPException(400, 'Provide a reason (5–500 characters)')
    db.add(HeadcountAudit(session_id=row.id, teacher_id=teacher.id,
                          previous_count=row.confirmed_count, confirmed_count=data.count,
                          reason=reason, recorded_at=datetime.now(timezone.utc).replace(tzinfo=None)))
    row.confirmed_count = data.count
    db.commit(); db.refresh(row)
    return serialize_session(row)

@app.get('/api/classes/{class_id}/sessions/{session_id}/headcount/history')
def headcount_history(class_id: int, session_id: int, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    row = db.query(AttendanceSession).filter_by(id=session_id, class_id=class_id, teacher_id=teacher.id).first()
    if row is None:
        raise HTTPException(404, 'Session not found')
    records = db.query(HeadcountAudit).filter_by(session_id=row.id).order_by(HeadcountAudit.id.desc()).all()
    return [dict(previous_count=r.previous_count, confirmed_count=r.confirmed_count,
                 reason=r.reason, recorded_at=r.recorded_at.isoformat()+'Z') for r in records]


# Phase 3.1: public, read-only attendance-code and location preflight.
# A successful preflight is NOT an attendance submission or identity verification.
class StudentPreflight(BaseModel):
    code: str
    latitude: float
    longitude: float
    accuracy_m: float


def distance_metres(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_radius_m = 6371000.0
    a1, a2 = math.radians(lat1), math.radians(lat2)
    da = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    h = math.sin(da / 2) ** 2 + math.cos(a1) * math.cos(a2) * math.sin(dl / 2) ** 2
    return 2 * earth_radius_m * math.asin(min(1.0, math.sqrt(h)))


@app.post('/api/student/validate-code')
def validate_student_code(data: StudentPreflight, db: Session = Depends(get_db)):
    # Return generic invalid-code errors to avoid revealing class rosters or sessions.
    if len(data.code) != 6 or not data.code.isascii() or not data.code.isdigit():
        raise HTTPException(400, 'Enter a valid six-digit attendance code')
    if not (-90 <= data.latitude <= 90 and -180 <= data.longitude <= 180):
        raise HTTPException(400, 'Invalid location coordinates')
    if not math.isfinite(data.accuracy_m) or not (0 <= data.accuracy_m <= 10000):
        raise HTTPException(400, 'Invalid location accuracy')
    session = db.query(AttendanceSession).filter_by(code=data.code).first()
    if session is None or session.status != 'active' or session.expires_at.replace(tzinfo=None) <= datetime.now(timezone.utc).replace(tzinfo=None):
        raise HTTPException(400, 'This attendance code is invalid, closed, or expired')
    if data.accuracy_m > session.radius_m:
        raise HTTPException(400, 'Location accuracy is too low for this session. Move to an area with better reception or ask your teacher for assistance.')
    distance = distance_metres(data.latitude, data.longitude, session.latitude, session.longitude)
    # Conservative uncertainty rule: reported accuracy circle must fit inside the radius.
    if distance + data.accuracy_m > session.radius_m:
        raise HTTPException(400, 'Your reported location cannot be verified within the allowed classroom radius')
    school_class = db.get(SchoolClass, session.class_id)
    return {
        'valid': True,
        'class_name': school_class.name if school_class else 'Class',
        'expires_at': session.expires_at.isoformat() + 'Z',
        'message': 'Code and reported location validated. Attendance has NOT been recorded. Face verification is required in the next phase.'
    }


# Phase 3.2: claimed-identity face comparison. No attendance record is created.
# Both YuNet and SFace model files are required; fail closed when unavailable.
@app.post('/api/student/verify-face')
async def verify_student_face(code: str = Form(...), roll_number: str = Form(...),
                              latitude: float = Form(...), longitude: float = Form(...),
                              accuracy_m: float = Form(...), image: UploadFile = File(...),
                              db: Session = Depends(get_db)):
    # Revalidate every condition at capture time, not just the earlier preflight.
    validate_student_code(StudentPreflight(code=code, latitude=latitude,
                          longitude=longitude, accuracy_m=accuracy_m), db)
    attendance_session = db.query(AttendanceSession).filter_by(code=code).first()
    student = db.query(Student).filter_by(class_id=attendance_session.class_id,
                                         roll_number=roll_number.strip()).first()
    if not student or student.archived or not student.photo_filename:
        raise HTTPException(400, 'No enrolled reference photograph is available for that roll number')
    model_dir = Path(__file__).parent / 'models'
    yunet = model_dir / 'face_detection_yunet_2023mar.onnx'
    sface = model_dir / 'face_recognition_sface_2021dec.onnx'
    if not yunet.is_file() or not sface.is_file():
        raise HTTPException(503, 'Face verification models are not configured; contact your teacher')
    data = await image.read(2_000_001)
    if len(data) > 2_000_000 or not data:
        raise HTTPException(400, 'Capture must be a JPEG image under 2 MB')
    import cv2
    import numpy as np
    from PIL import Image, UnidentifiedImageError
    try:
        captured = Image.open(io.BytesIO(data))
        captured.verify()
        captured = Image.open(io.BytesIO(data)).convert('RGB')
        if captured.width * captured.height > 8_000_000:
            raise ValueError('Capture resolution too high')
        reference = Image.open(photos / student.photo_filename).convert('RGB')
    except (OSError, ValueError, UnidentifiedImageError):
        raise HTTPException(400, 'Invalid capture or enrolled reference photograph')
    def extract(im):
        im.thumbnail((1000, 1000))
        rgb = np.asarray(im)
        bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
        h, w = bgr.shape[:2]
        detector = cv2.FaceDetectorYN_create(str(yunet), '', (w, h), 0.75, 0.3, 5000)
        _, faces = detector.detect(bgr)
        if faces is None or len(faces) != 1:
            return None
        return bgr, faces[0]
    try:
        a = extract(captured)
        b = extract(reference)
        if a is None:
            return {'status': 'review_required', 'message': 'Capture must contain exactly one clearly visible face. No attendance recorded.'}
        if b is None:
            return {'status': 'review_required', 'message': 'Enrolled photograph must contain exactly one clearly visible face. Ask your teacher to update it.'}
        recognizer = cv2.FaceRecognizerSF_create(str(sface), '')
        feature_a = recognizer.feature(recognizer.alignCrop(a[0], a[1]))
        feature_b = recognizer.feature(recognizer.alignCrop(b[0], b[1]))
        score = float(recognizer.match(feature_a, feature_b, cv2.FaceRecognizerSF_FR_COSINE))
    except (cv2.error, ValueError) as exc:
        raise HTTPException(503, 'Face model could not process the images; ask your teacher for assistance') from exc
    # Conservative prototype threshold; requires calibration on consenting volunteers.
    # A matching face is not proof of liveness or physical presence.
    if score >= 0.45:
        attempt = VerificationAttempt(nonce=secrets.token_urlsafe(32),
                                      session_id=attendance_session.id, student_id=student.id,
                                      expires_at=min(attendance_session.expires_at.replace(tzinfo=None),
                                                     datetime.now(timezone.utc).replace(tzinfo=None)+timedelta(minutes=5)))
        db.add(attempt)
        db.commit()
        return {'status': 'candidate_match', 'verification_token': attempt.nonce,
                'message': 'Face similarity check passed. Complete your gesture and submit attendance.'}
    return {'status': 'review_required', 'message': 'Face similarity was inconclusive. Ask your teacher for review. No attendance recorded.'}


# Demo-only static hand-pose check. Does not identify a person or mark attendance.
@app.post('/api/student/verify-gesture')
async def verify_student_gesture(code: str = Form(...), roll_number: str = Form(...),
                                 latitude: float = Form(...), longitude: float = Form(...),
                                 accuracy_m: float = Form(...), image: UploadFile = File(...),
                                 verification_token: str = Form(...),
                                 db: Session = Depends(get_db)):
    validate_student_code(StudentPreflight(code=code, latitude=latitude,
                          longitude=longitude, accuracy_m=accuracy_m), db)
    session = db.query(AttendanceSession).filter_by(code=code).first()
    student = db.query(Student).filter_by(class_id=session.class_id,
                                         roll_number=roll_number.strip(), archived=False).first()
    if not student or not student.gesture:
        raise HTTPException(400, 'Student not found or no gesture assigned; ask your teacher')
    attempt = db.query(VerificationAttempt).filter_by(nonce=verification_token, session_id=session.id,
                                                        student_id=student.id, consumed=False).first()
    if not attempt or attempt.expires_at <= datetime.now(timezone.utc).replace(tzinfo=None):
        raise HTTPException(403, 'Face verification has expired. Please verify your face again.')
    if attempt.completed:
        return {'status': 'gesture_match', 'detected': student.gesture, 'expected': student.gesture,
                'consistent_frames': 3, 'message': 'Gesture verified. Submit your attendance.'}
    data = await image.read(2_000_001)
    if not data or len(data) > 2_000_000:
        raise HTTPException(400, 'Gesture image must be under 2 MB')
    try:
        import cv2, numpy as np
        import mediapipe as mp
        from PIL import Image
        im = Image.open(io.BytesIO(data)).convert('RGB')
        if im.width * im.height > 8_000_000:
            raise ValueError('Image too large')
        rgb = np.asarray(im)
    except (OSError, ValueError):
        raise HTTPException(400, 'Invalid gesture image')
    except ImportError:
        raise HTTPException(503, 'MediaPipe is not installed; see GESTURE_DEMO_README.md')
    try:
        hands_api = mp.solutions.hands
    except AttributeError:
        raise HTTPException(503, 'This demo requires MediaPipe 0.10.21 (legacy Hands API)')
    with hands_api.Hands(static_image_mode=True, max_num_hands=2,
                         min_detection_confidence=0.55) as hands:
        result = hands.process(rgb)
    if not result.multi_hand_landmarks or len(result.multi_hand_landmarks) != 1:
        return {'status': 'review_required', 'detected': None, 'expected': student.gesture,
                'message': 'Show exactly one clearly visible hand to the camera. No attendance recorded.'}
    pts = result.multi_hand_landmarks[0].landmark
    # Joint-angle-based finger states are less sensitive to finger overlap
    # than fingertip-to-knuckle distance ratios. These are demo heuristics.
    def joint_angle(a, b, c):
        p1, p2, p3 = pts[a], pts[b], pts[c]
        v1 = (p1.x - p2.x, p1.y - p2.y)
        v2 = (p3.x - p2.x, p3.y - p2.y)
        magnitude = math.hypot(*v1) * math.hypot(*v2)
        if magnitude < 1e-8:
            return 0.0
        cosine = max(-1.0, min(1.0, (v1[0] * v2[0] + v1[1] * v2[1]) / magnitude))
        return math.degrees(math.acos(cosine))

    def finger_extended(mcp, pip, dip, tip):
        return joint_angle(mcp, pip, dip) > 155 and joint_angle(pip, dip, tip) > 150

    index = finger_extended(5, 6, 7, 8)
    middle = finger_extended(9, 10, 11, 12)
    ring = finger_extended(13, 14, 15, 16)
    pinky = finger_extended(17, 18, 19, 20)

    thumb = joint_angle(2, 3, 4) > 150
    thumb_up = thumb and pts[4].y < pts[2].y and not any((index, middle, ring, pinky))

    if thumb_up:
        detected = 'thumbs_up'
    elif index and middle and not ring and not pinky:
        detected = 'v_sign'
    elif all((index, middle, ring, pinky)):
        detected = 'open_palm'
    elif not any((index, middle, ring, pinky)) and not thumb:
        detected = 'fist'
    else:
        detected = None
    matched = detected == student.gesture
    attempt.gesture_streak = min(3, attempt.gesture_streak + 1) if matched else 0
    if attempt.gesture_streak >= 3:
        attempt.completed = True
    db.commit()
    return {'status': 'gesture_match' if attempt.completed else 'review_required',
            'consistent_frames': attempt.gesture_streak,
            'detected': detected, 'expected': student.gesture,
            'message': ('Gesture shape matched the registered choice. This is supplementary demo evidence, not identity proof or recorded attendance.'
                        if matched else 'Gesture did not match or was unclear. Ask the teacher to review; no attendance recorded.')}


class AttendanceSubmission(BaseModel):
    code: str
    roll_number: str
    verification_token: str
    latitude: float
    longitude: float
    accuracy_m: float

@app.post('/api/student/submit-attendance')
def submit_attendance(data: AttendanceSubmission, db: Session = Depends(get_db)):
    validate_student_code(StudentPreflight(code=data.code, latitude=data.latitude,
                          longitude=data.longitude, accuracy_m=data.accuracy_m), db)
    session = db.query(AttendanceSession).filter_by(code=data.code).first()
    student = db.query(Student).filter_by(class_id=session.class_id,
                                         roll_number=data.roll_number.strip(), archived=False).first()
    if not student:
        raise HTTPException(400, 'Student not found')
    attempt = db.query(VerificationAttempt).filter_by(nonce=data.verification_token,
                         session_id=session.id, student_id=student.id).first()
    if not attempt or not attempt.completed or attempt.consumed or attempt.expires_at <= datetime.now(timezone.utc).replace(tzinfo=None):
        raise HTTPException(403, 'Complete face and gesture verification again')
    if db.query(AttendanceRecord).filter_by(session_id=session.id, student_id=student.id).first():
        raise HTTPException(409, 'Attendance has already been submitted for this session')
    record = AttendanceRecord(session_id=session.id, student_id=student.id,
                              status='submitted', submitted_at=datetime.now(timezone.utc).replace(tzinfo=None))
    attempt.consumed = True
    db.add(record)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(409, 'Attendance already submitted or database conflict')
    return {'status': 'submitted', 'message': 'Attendance submitted successfully. Await teacher finalization.'}

class AttendanceDecisionRequest(BaseModel):
    student_id: int
    final_status: str
    reason: str = ''

@app.put('/api/classes/{class_id}/sessions/{session_id}/attendance/decision')
def set_attendance_decision(class_id: int, session_id: int, data: AttendanceDecisionRequest,
                            teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    session = db.query(AttendanceSession).filter_by(id=session_id, class_id=class_id, teacher_id=teacher.id).first()
    if not session:
        raise HTTPException(404, 'Session not found')
    ensure_editable(session, db)
    student = db.query(Student).filter_by(id=data.student_id, class_id=class_id).first()
    if not student:
        raise HTTPException(404, 'Student not found in this class')
    if data.final_status not in ('present', 'absent'):
        raise HTTPException(422, 'Final status must be present or absent')
    reason = data.reason.strip()
    submitted = db.query(AttendanceRecord).filter_by(session_id=session_id, student_id=student.id).first() is not None
    record = db.query(AttendanceDecision).filter_by(session_id=session_id, student_id=student.id).first()
    previous = record.final_status if record else None
    needs_reason = (previous is not None or
                    (data.final_status == 'absent' and submitted) or
                    (data.final_status == 'present' and not submitted))
    if (needs_reason and len(reason) < 5) or len(reason) > 1000:
        raise HTTPException(422, 'Provide a reason of 5 to 1000 characters for exceptions or corrections')
    if previous == data.final_status:
        raise HTTPException(409, 'Final attendance already has that status; no change recorded')
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if record:
        record.final_status = data.final_status
        record.decided_by = teacher.id
        record.decided_at = now
    else:
        db.add(AttendanceDecision(session_id=session_id, student_id=student.id,
                                  final_status=data.final_status, decided_by=teacher.id, decided_at=now))
    db.add(AttendanceDecisionAudit(session_id=session_id, student_id=student.id, teacher_id=teacher.id,
                                   previous_status=previous, new_status=data.final_status,
                                   reason=reason, changed_at=now))
    db.commit()
    return {'student_id': student.id, 'previous_status': previous, 'final_status': data.final_status,
            'message': 'Final attendance saved with audit history'}

@app.get('/api/classes/{class_id}/sessions/{session_id}/attendance/audit')
def attendance_decision_audit(class_id: int, session_id: int, teacher: Teacher = Depends(current_teacher),
                              db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    session = db.query(AttendanceSession).filter_by(id=session_id, class_id=class_id, teacher_id=teacher.id).first()
    if not session:
        raise HTTPException(404, 'Session not found')
    students = {s.id: s for s in db.query(Student).filter_by(class_id=class_id).all()}
    teachers = {t.id: t.username for t in db.query(Teacher).filter_by(id=teacher.id).all()}
    rows = db.query(AttendanceDecisionAudit).filter_by(session_id=session_id).order_by(AttendanceDecisionAudit.id.desc()).all()
    return [{'id': a.id, 'student_id': a.student_id,
             'roll_number': students[a.student_id].roll_number if a.student_id in students else 'Deleted student',
             'student_name': students[a.student_id].name if a.student_id in students else 'Deleted student',
             'teacher': teachers.get(a.teacher_id, 'Unknown teacher'),
             'previous_status': a.previous_status, 'new_status': a.new_status,
             'reason': a.reason, 'changed_at': a.changed_at.isoformat()+'Z'} for a in rows]

@app.get('/api/classes/{class_id}/sessions/{session_id}/attendance')
def session_attendance(class_id: int, session_id: int, teacher: Teacher = Depends(current_teacher),
                       db: Session = Depends(get_db)):
    owned_class(class_id, teacher, db)
    session = db.query(AttendanceSession).filter_by(id=session_id, class_id=class_id, teacher_id=teacher.id).first()
    if not session:
        raise HTTPException(404, 'Session not found')
    students = db.query(Student).filter_by(class_id=class_id).order_by(Student.roll_number).all()
    records = {r.student_id: r for r in db.query(AttendanceRecord).filter_by(session_id=session_id).all()}
    decisions = {d.student_id: d for d in db.query(AttendanceDecision).filter_by(session_id=session_id).all()}
    return [{'student_id': s.id, 'roll_number': s.roll_number, 'name': s.name,
             'status': records[s.id].status if s.id in records else 'not_submitted',
             'submitted_at': records[s.id].submitted_at.isoformat()+'Z' if s.id in records else None,
             'final_status': decisions[s.id].final_status if s.id in decisions else 'not_finalized',
             'decided_at': decisions[s.id].decided_at.isoformat()+'Z' if s.id in decisions else None}
            for s in students]

# Phase 5: additive archive events; no existing attendance records are removed.
class SessionVisibility(Base):
    __tablename__ = 'session_visibility_audit'
    id = Column(Integer, primary_key=True)
    session_id = Column(Integer, ForeignKey('attendance_sessions.id'), nullable=False)
    teacher_id = Column(Integer, ForeignKey('teachers.id'), nullable=False)
    archived = Column(Boolean, nullable=False)
    reason = Column(Text, nullable=False)
    changed_at = Column(DateTime, nullable=False)

Base.metadata.create_all(bind=engine)

class VisibilityRequest(BaseModel):
    archived: bool
    reason: str

@app.put('/api/classes/{class_id}/sessions/{session_id}/visibility')
def change_visibility(class_id:int, session_id:int, data:VisibilityRequest, teacher:Teacher=Depends(current_teacher), db:Session=Depends(get_db)):
    owned_class(class_id, teacher, db)
    session = db.query(AttendanceSession).filter_by(id=session_id,class_id=class_id,teacher_id=teacher.id).first()
    if not session: raise HTTPException(404,'Session not found')
    if not data.reason.strip(): raise HTTPException(422,'Reason required')
    if data.archived and serialize_session(session)['status']=='active': raise HTTPException(409,'Close the active session before archiving')
    db.add(SessionVisibility(session_id=session_id,teacher_id=teacher.id,archived=data.archived,reason=data.reason.strip(),changed_at=datetime.now(timezone.utc).replace(tzinfo=None)))
    db.commit()
    return {'ok':True}

@app.get('/api/classes/{class_id}/visibility')
def visibility(class_id:int, teacher:Teacher=Depends(current_teacher), db:Session=Depends(get_db)):
    owned_class(class_id,teacher,db)
    rows=db.query(SessionVisibility).join(AttendanceSession,AttendanceSession.id==SessionVisibility.session_id).filter(AttendanceSession.class_id==class_id,AttendanceSession.teacher_id==teacher.id).order_by(SessionVisibility.id).all()
    return [{'session_id':r.session_id,'archived':r.archived,'reason':r.reason,'teacher':teacher.username,'changed_at':r.changed_at.isoformat()+'Z'} for r in rows]

@app.post('/api/classes/{class_id}/sessions/{session_id}/attendance/bulk')
def bulk_finalize(class_id:int,session_id:int,teacher:Teacher=Depends(current_teacher),db:Session=Depends(get_db)):
    owned_class(class_id,teacher,db)
    session = workflow_session(class_id,session_id,teacher,db)
    ensure_editable(session,db)
    existing={r.student_id for r in db.query(AttendanceDecision).filter_by(session_id=session_id).all()}
    rows=db.query(AttendanceRecord).join(Student,Student.id==AttendanceRecord.student_id).filter(AttendanceRecord.session_id==session_id,AttendanceRecord.status=='submitted',Student.class_id==class_id).all()
    now=datetime.now(timezone.utc).replace(tzinfo=None)
    count=0
    for r in rows:
        if r.student_id in existing: continue
        db.add(AttendanceDecision(session_id=session_id,student_id=r.student_id,final_status='present',decided_by=teacher.id,decided_at=now))
        db.add(AttendanceDecisionAudit(session_id=session_id,student_id=r.student_id,teacher_id=teacher.id,new_status='present',reason='Bulk finalization of verified submission',changed_at=now))
        count+=1
    db.commit()
    return {'count':count}

@app.get('/api/classes/{class_id}/report')
def class_report(class_id:int, session_id:Optional[int]=None, teacher:Teacher=Depends(current_teacher),db:Session=Depends(get_db)):
    owned_class(class_id,teacher,db)
    sessions=db.query(AttendanceSession).filter_by(class_id=class_id,teacher_id=teacher.id)
    if session_id is not None: sessions=sessions.filter_by(id=session_id)
    return [dict(row,session_id=s.id,date=serialize_session(s)['created_at'],estimated_headcount=max(s.face_count or 0,s.person_count or 0)) for s in sessions.order_by(AttendanceSession.id.desc()).all() for row in session_attendance(class_id,s.id,teacher,db)]

@app.get('/api/classes/{class_id}/export/{fmt}')
def export_report(class_id:int,fmt:str,session_id:Optional[int]=None,mode:str="whole",month:Optional[str]=None,theme:Optional[str]=None,teacher:Teacher=Depends(current_teacher),db:Session=Depends(get_db)):
    from fastapi.responses import Response
    from report_register import register, render
    import re
    c=owned_class(class_id,teacher,db)
    if fmt not in ('csv','xlsx','pdf'): raise HTTPException(404,'Unknown format')
    if mode not in ('monthly','whole'): raise HTTPException(422,'Unknown report type')
    if mode=='monthly' and not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',month or ''): raise HTTPException(422,'Select a valid month')
    headers,values=register(class_report(class_id,session_id,teacher,db),mode,month)
    title='Monthly attendance register' if mode=='monthly' else 'Consolidated attendance report'
    if theme in ('lavender','eucalyptus'):
        from themed_report import render_themed
        sessions=db.query(AttendanceSession).filter_by(class_id=class_id,teacher_id=teacher.id)
        if session_id is not None: sessions=sessions.filter_by(id=session_id)
        content,mime=render_themed(dict(rows=class_report(class_id,session_id,teacher,db),sessions=[serialize_session(x) for x in sessions.all()],mode=mode,month=month,fmt=fmt,title=title,subtitle=f'{c.name} | {c.subject or "No subject"} | {month if mode=="monthly" else "All months"} | IST',theme=theme))
    else:
        content,mime=render(headers,values,fmt,title,f'{c.name} | {c.subject or "No subject"} | {month if mode=="monthly" else "All months"} | IST')
    return Response(content,media_type=mime,headers={'Content-Disposition':f'attachment; filename="biosign-{mode}-{month or "all"}.{fmt}"'})

@app.get('/api/classes/{class_id}/sessions/{session_id}/qr')
def session_qr(class_id:int,session_id:int,teacher:Teacher=Depends(current_teacher),db:Session=Depends(get_db)):
    import qrcode
    from fastapi.responses import Response
    owned_class(class_id,teacher,db)
    s=db.query(AttendanceSession).filter_by(id=session_id,class_id=class_id,teacher_id=teacher.id).first()
    if not s: raise HTTPException(404,'Session not found')
    out=io.BytesIO(); qrcode.make(s.code).save(out,format='PNG'); return Response(out.getvalue(),media_type='image/png')


# Phase 7.5: audited session reconciliation.
class WorkflowAudit(Base):
    __tablename__ = 'session_workflow_audit'
    id = Column(Integer, primary_key=True)
    session_id = Column(Integer, ForeignKey('attendance_sessions.id'), nullable=False)
    teacher_id = Column(Integer, ForeignKey('teachers.id'), nullable=False)
    action = Column(String(40), nullable=False)
    reason = Column(Text, nullable=False)
    changed_at = Column(DateTime, nullable=False)
Base.metadata.create_all(bind=engine)

class WorkflowRequest(BaseModel):
    reason: str = ''

def workflow_session(class_id, session_id, teacher, db):
    owned_class(class_id, teacher, db)
    row = db.query(AttendanceSession).filter_by(id=session_id,class_id=class_id,teacher_id=teacher.id).first()
    if not row: raise HTTPException(404,'Session not found')
    return row

def is_archived(row, db):
    event = db.query(SessionVisibility).filter_by(session_id=row.id).order_by(SessionVisibility.id.desc()).first()
    return bool(event and event.archived)

def ensure_editable(row, db):
    if row.status == 'finalized' or is_archived(row,db):
        raise HTTPException(409,'Restore or reopen the session before editing')

def workflow_state(row, db):
    roster = db.query(Student).filter_by(class_id=row.class_id).all()
    decisions = {d.student_id:d.final_status for d in db.query(AttendanceDecision).filter_by(session_id=row.id).all()}
    present = sum(decisions.get(s.id)=='present' for s in roster)
    absent = sum(decisions.get(s.id)=='absent' for s in roster)
    status = serialize_session(row)['status']
    return dict(status=status, archived=is_archived(row,db), present=present, absent=absent, pending=len(roster)-present-absent, confirmed=row.confirmed_count, estimated=max(row.face_count or 0,row.person_count or 0), difference=None if row.confirmed_count is None else present-row.confirmed_count)

def workflow_log(row,teacher,db,action,reason):
    db.add(WorkflowAudit(session_id=row.id,teacher_id=teacher.id,action=action,reason=reason,changed_at=datetime.now(timezone.utc).replace(tzinfo=None)))

@app.get('/api/classes/{class_id}/sessions/{session_id}/attendance/workflow')
def get_workflow(class_id:int,session_id:int,teacher:Teacher=Depends(current_teacher),db:Session=Depends(get_db)):
    row=workflow_session(class_id,session_id,teacher,db)
    state=workflow_state(row,db)
    state['history']=[dict(action=a.action,reason=a.reason,date=a.changed_at.isoformat()+'Z') for a in db.query(WorkflowAudit).filter_by(session_id=row.id).order_by(WorkflowAudit.id.desc()).all()]
    return state

@app.post('/api/classes/{class_id}/sessions/{session_id}/attendance/workflow/{action}')
def change_workflow(class_id:int,session_id:int,action:str,data:WorkflowRequest,teacher:Teacher=Depends(current_teacher),db:Session=Depends(get_db)):
    row=workflow_session(class_id,session_id,teacher,db)
    state=workflow_state(row,db)
    reason=data.reason.strip()
    if len(reason)>1000: raise HTTPException(422,'Reason too long')
    if state['archived']: raise HTTPException(409,'Restore archived session first')
    if action=='reopen':
        if row.status!='finalized' or len(reason)<5: raise HTTPException(409,'Finalized session and reason required')
        row.status='closed'
    else:
        ensure_editable(row,db)
        if action=='close':
            row.status='closed'
        elif action=='absent':
            if state['status']=='active': raise HTTPException(409,'Close submissions first')
            existing={d.student_id for d in db.query(AttendanceDecision).filter_by(session_id=row.id).all()}
            submitted={r.student_id for r in db.query(AttendanceRecord).filter_by(session_id=row.id).all()}
            now=datetime.now(timezone.utc).replace(tzinfo=None)
            for student in db.query(Student).filter_by(class_id=class_id).all():
                if student.id in existing or student.id in submitted: continue
                db.add(AttendanceDecision(session_id=row.id,student_id=student.id,final_status='absent',decided_by=teacher.id,decided_at=now))
                db.add(AttendanceDecisionAudit(session_id=row.id,student_id=student.id,teacher_id=teacher.id,new_status='absent',reason='Bulk absent: no submission',changed_at=now))
        elif action=='finalize':
            if state['status']=='active' or state['pending'] or state['confirmed'] is None: raise HTTPException(409,'Close submissions, confirm headcount and resolve all pending decisions first')
            if state['difference'] and len(reason)<5: raise HTTPException(422,'Explain the unresolved headcount discrepancy')
            reason=f"Confirmed headcount {state['confirmed']}; finalized present {state['present']}. {reason}"
            row.status='finalized'
        else: raise HTTPException(404,'Unknown action')
    workflow_log(row,teacher,db,action,reason or action)
    db.commit()
    return workflow_state(row,db)
