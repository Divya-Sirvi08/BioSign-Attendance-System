"""Headcount estimates with visual bounding boxes; not biometric identification.
Optional local models:
  backend/models/face_detection_yunet_2023mar.onnx (OpenCV YuNet)
  backend/models/yolov8s.pt (Ultralytics person detection)
No models are downloaded automatically.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
import cv2

MODELS = Path(__file__).parent / 'models'

def detect_headcount(image: Image.Image):
    rgb = np.array(image.convert('RGB'))
    h, w = rgb.shape[:2]
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    face_boxes = []
    method = 'Haar fallback'
    model = MODELS / 'face_detection_yunet_2023mar.onnx'
    if model.is_file() and hasattr(cv2, 'FaceDetectorYN_create'):
        detector = cv2.FaceDetectorYN_create(str(model), '', (w,h), 0.65, 0.3, 5000)
        _, faces = detector.detect(bgr)
        if faces is not None:
            for f in faces:
                x,y,bw,bh = map(int,f[:4]); face_boxes.append((x,y,x+bw,y+bh))
        method = 'YuNet'
    else:
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
        if cascade.empty():
            raise RuntimeError('OpenCV Haar detector unavailable')
        for x,y,bw,bh in cascade.detectMultiScale(gray, scaleFactor=1.07, minNeighbors=4, minSize=(18,18)):
            face_boxes.append((int(x),int(y),int(x+bw),int(y+bh)))
    people = []
    person_model = MODELS / 'yolov8s.pt'
    if person_model.is_file():
        try:
            from ultralytics import YOLO
            predictions = YOLO(str(person_model)).predict(source=rgb, conf=0.20, classes=[0], verbose=False)
            for b in predictions[0].boxes.xyxy.cpu().numpy():
                people.append(tuple(map(int,b[:4])))
            method += ' + YOLO person'
        except ImportError:
            method += ' (YOLO dependency missing)'
    output = image.convert('RGB').copy()
    draw = ImageDraw.Draw(output)
    thickness = max(2, w//350)
    for box in people:
        draw.rectangle(box, outline='#2563eb', width=thickness)
    for box in face_boxes:
        draw.rectangle(box, outline='#16a34a', width=thickness)
    return {'face_count':len(face_boxes), 'person_count':len(people) if person_model.is_file() and 'YOLO person' in method else None,
            'method':method, 'annotated':output}
