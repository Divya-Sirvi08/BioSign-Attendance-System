# BioSign – Intelligent Attendance Management System Using Gesture Recognition and Geofencing

**An AI-powered attendance management system integrating computer vision, face verification, gesture recognition and geolocation-based validation.**

BioSign is an intelligent attendance management system designed to make classroom attendance more efficient and reliable. It combines a teacher and student portal with computer vision, face verification, location validation and automated person detection.

---

## 1. Project Overview

Traditional attendance methods are time-consuming and can be vulnerable to proxy attendance. BioSign introduces a digital attendance workflow that allows teachers to manage classes and students while students verify their attendance through a session-specific code, geolocation and face verification.

### Key Features

- **Teacher Portal:** Teacher authentication and dashboard.
- **Student Portal:** Dedicated student attendance interface.
- **Class Management:** Create classes and manage student information.
- **Attendance Code Validation:** Time-limited attendance code generation.
- **Geolocation Verification:** Validates student location against classroom location.
- **Face Verification:** Compares student faces against enrolled reference photographs.
- **Face Detection:** Uses OpenCV YuNet.
- **Face Recognition:** Uses OpenCV SFace.
- **Person Detection:** Uses YOLOv8 for classroom person detection.
- **Attendance Management:** Review and manage attendance records.
- **Reports:** Attendance reporting functionality.

## 2. Technology Stack

| Component | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Python, FastAPI |
| Database | MySQL |
| Database Connectivity | SQLAlchemy, PyMySQL |
| Computer Vision | OpenCV, MediaPipe |
| Person Detection | YOLOv8, Ultralytics |
| Face Detection | YuNet |
| Face Recognition | SFace |
| API | REST API |
| Version Control | Git, GitHub |

## 3. Project Structure

```text
BioSign-Attendance-System/
│
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   ├── create_teacher.py
│   ├── headcount.py
│   ├── report_register.py
│   ├── reset_password.py
│   ├── themed_report.py
│   ├── models/
│   │   └── (Download required AI models)
│   └── .env.example
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── public/
│   ├── package.json
│   └── package-lock.json
│
├── .gitignore
└── README.md
```

## 4. Prerequisites

Install the following before setting up the project.

| Software | Recommended Version |
|---|---|
| Python | 3.10.x |
| Node.js | LTS version |
| npm | Comes with Node.js |
| MySQL Server | 8.x |
| Git | Latest stable version |
| MySQL Workbench | Optional |

### Download Links

- Python: https://www.python.org/downloads/
- Node.js: https://nodejs.org/
- MySQL: https://dev.mysql.com/downloads/installer/
- Git: https://git-scm.com/downloads/

Verify the installations:

```bash
python --version
node --version
npm --version
git --version
```

On Windows, use `py -3.10 --version` to verify Python 3.10 if necessary.

## 5. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd BioSign-Attendance-System-main
```

Replace `YOUR_GITHUB_REPOSITORY_URL` with your GitHub repository URL.

## 6. Database Setup – MySQL

### Step 1: Install MySQL

Install MySQL Server and optionally MySQL Workbench.

### Step 2: Create the database

Open MySQL Workbench or MySQL command line and execute:

```sql
CREATE DATABASE biosign
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;
```

### Step 3: Verify the database

```sql
SHOW DATABASES;
USE biosign;
```

The application uses the `biosign` database.

**Note:** Creating the database does not necessarily create all application tables. The backend's database initialization or migration logic must also be executed.

## 7. Backend Setup

### Step 1: Navigate to the backend directory

```powershell
cd backend
```

### Step 2: Create a Python virtual environment

```powershell
py -3.10 -m venv .venv
```

### Step 3: Activate the virtual environment

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

### Step 4: Upgrade pip

```bash
python -m pip install --upgrade pip
```

### Step 5: Install backend dependencies

```bash
pip install -r requirements.txt
```

This installs the Python packages specified in the backend requirements file, including the dependencies used for:

- FastAPI
- Uvicorn
- SQLAlchemy
- PyMySQL
- OpenCV
- OpenCV-contrib
- MediaPipe
- Image processing and computer vision

### Step 6: Install Ultralytics

If not already included in `requirements.txt`:

```bash
pip install ultralytics
```

Official documentation: https://docs.ultralytics.com/

### Step 7: Verify dependencies

```bash
python -c "import cv2, mediapipe, fastapi, sqlalchemy, ultralytics; print('Dependencies installed successfully')"
```

## 8. Environment Variables

Create a `.env` file inside the `backend` directory.

Use the following example configuration:

```env
DATABASE_URL=mysql+pymysql://YOUR_USERNAME:YOUR_PASSWORD@localhost:3306/biosign

JWT_SECRET=REPLACE_WITH_A_RANDOM_SECRET
```

Replace the placeholders with your own MySQL credentials and a securely generated JWT secret.

If your MySQL password contains special characters, URL-encode them in the database connection string. For example, `@` becomes `%40`.

### Security Guidelines

- Never upload the actual `.env` file.
- Never publish database passwords.
- Never commit JWT secrets or API keys.
- Keep `.env.example` with placeholder values only.
- Use separate secrets for development and production.

## 9. AI Model Downloads and Configuration

BioSign uses pretrained AI models for person detection, face detection and face verification.

The model files are intentionally excluded from this GitHub repository because they are large binary files.

### Model Directory

Create the following directory:

```powershell
mkdir models
```

Place the downloaded models inside:

`backend/models/`

### A. YOLOv8n – Person Detection

**Filename:** `yolov8n.pt`

Purpose:
- Detects people in classroom images.
- Provides lightweight person detection.

Download:

https://github.com/ultralytics/assets/releases/download/v8.2.0/yolov8n.pt

### B. YOLOv8s – Person Detection

**Filename:** `yolov8s.pt`

Purpose:
- Larger YOLOv8 model.
- Provides an alternative person detection model with a higher computational requirement.

Download:

https://github.com/ultralytics/assets/releases/download/v8.2.0/yolov8s.pt

Official documentation:

https://docs.ultralytics.com/models/yolov8/

### C. YuNet – Face Detection

**Filename:** `face_detection_yunet_2023mar.onnx`

Purpose:
- Detects faces in images.
- Identifies face bounding boxes and facial landmarks.

Download:

https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx

### D. SFace – Face Recognition

**Filename:** `face_recognition_sface_2021dec.onnx`

Purpose:
- Extracts facial feature representations.
- Supports face comparison and verification.

Download:

https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx

### Final Model Directory

```text
backend/
│
└── models/
    ├── yolov8n.pt
    ├── yolov8s.pt
    ├── face_detection_yunet_2023mar.onnx
    └── face_recognition_sface_2021dec.onnx
```

**Important:**

- Preserve the exact filenames expected by the backend.
- Do not rename model files unless their paths are also updated in the source code.
- Check model licences before redistributing pretrained weights.
- If your application uses different model filenames, follow the filenames specified in the source code.

## 10. Start the Backend Server

Make sure you are inside the backend directory and your virtual environment is activated.

Execute:

```bash
python -m uvicorn main:app --reload
```

Backend URL:

```text
http://127.0.0.1:8000
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

Keep the backend terminal running.

## 11. Frontend Setup

Open a separate terminal.

### Step 1: Navigate to the frontend directory

```powershell
cd frontend
```

### Step 2: Install frontend dependencies

```bash
npm install
```

This installs all frontend packages specified in `package.json` and the lockfile.

### Step 3: Start the frontend

```bash
npm run dev
```

Frontend URL:

```text
http://localhost:3000
```

Keep both the frontend and backend servers running simultaneously.

If the frontend requires a backend API URL, configure the environment variable expected by the frontend code.

## 12. Create a Teacher Account

Open another terminal and navigate to the backend:

```powershell
cd backend
```

Activate the virtual environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

Run:

```bash
python create_teacher.py
```

Follow the prompts to create the teacher account.

Use the generated credentials to log in to the Teacher Portal.

## 13. Application Workflow

1. The teacher logs into the Teacher Portal.
2. The teacher creates or selects a class.
3. Student information and reference photographs are registered.
4. The teacher initiates an attendance session.
5. A time-limited attendance code is generated.
6. The student opens the Student Portal.
7. The student enters the attendance code.
8. BioSign validates the attendance code and geolocation.
9. The student's face is verified against their enrolled reference photograph.
10. The attendance workflow proceeds to teacher-side review and management.

## 14. Running the Complete Application

Two terminals are required.

### Terminal 1 – Backend

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn main:app --reload
```

### Terminal 2 – Frontend

```powershell
cd frontend
npm run dev
```

Open the application:

http://localhost:3000

## 15. Troubleshooting

| Issue | Possible Solution |
|---|---|
| MySQL connection error | Verify MySQL is running and `.env` credentials are correct. |
| Module not found | Activate the virtual environment and install requirements. |
| YOLO dependency missing | Install `ultralytics`. |
| YOLO model not found | Verify model filenames and paths. |
| Face model missing | Download the YuNet and SFace model files. |
| Face verification fails | Check whether the student's reference photograph is enrolled. |
| Frontend API error | Verify the backend is running and the API URL is correct. |
| Port already in use | Stop the other process or configure another port. |
| PowerShell activation blocked | Use the process-scoped execution policy command. |

## 16. Security and Privacy

- Never upload student photographs or personal information.
- Never commit `.env` files or credentials.
- Restrict access to student records and attendance information.
- Protect authentication secrets.
- Follow third-party model licensing requirements.

## 17. Future Enhancements

- Improved face verification accuracy.
- Enhanced anti-spoofing and liveness detection.
- Improved classroom person-count accuracy.
- Advanced attendance analytics.
- Improved scalability and deployment support.

## 18. Acknowledgements

BioSign uses open-source technologies and pretrained models, including:

- FastAPI
- Next.js
- OpenCV
- MediaPipe
- Ultralytics YOLO
- MySQL

Refer to their respective documentation and licences for further information.

---

**BioSign – Making Classroom Attendance Smarter with AI.**
