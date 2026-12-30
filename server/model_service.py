from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import json
import sys

import torch
from PIL import Image
import segmentation_models_pytorch as smp
from torchvision import transforms


ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / 'model' / 'best_model.pth'
LABELS_PATH = ROOT / 'model' / 'category_id.txt'
PORT = 3002


def read_labels():
    labels = {}
    for line in LABELS_PATH.read_text(encoding='utf-8').splitlines():
        parts = line.strip().split(maxsplit=1)
        if len(parts) == 2:
            labels[int(parts[0])] = parts[1]
    return labels


if not MODEL_PATH.is_file():
    raise FileNotFoundError(f'Model weights not found: {MODEL_PATH}')

labels = read_labels()
device = torch.device('cpu')
model = smp.DeepLabV3Plus(encoder_name='resnet50', encoder_weights=None, in_channels=3, classes=104)
checkpoint = torch.load(MODEL_PATH, map_location=device, weights_only=True)
if isinstance(checkpoint, dict) and 'state_dict' in checkpoint:
    checkpoint = checkpoint['state_dict']
model.load_state_dict(checkpoint)
model.to(device).eval()

preprocess = transforms.Compose([
    transforms.Resize((256, 256)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])


def identify(image_bytes):
    from io import BytesIO
    image = Image.open(BytesIO(image_bytes)).convert('RGB')
    tensor = preprocess(image).unsqueeze(0).to(device)
    with torch.inference_mode():
        logits = model(tensor)[0]
        probabilities = torch.softmax(logits, dim=0)
        classes = logits.argmax(dim=0)

    pixel_count = classes.numel()
    foods = []
    for class_id in torch.unique(classes).tolist():
        if class_id == 0 or class_id not in labels:
            continue
        mask = classes == class_id
        area_percent = float(mask.sum().item() / pixel_count * 100)
        if area_percent < 0.25:
            continue
        confidence = float(probabilities[class_id][mask].mean().item())
        foods.append({
            'classId': class_id,
            'name': labels[class_id],
            'confidence': round(confidence, 3),
            'areaPercent': round(area_percent, 1),
        })
    foods.sort(key=lambda food: food['areaPercent'], reverse=True)
    return {'foods': foods[:12], 'model': 'FoodSeg103 DeepLabV3+ ResNet50'}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != '/health':
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(b'{"ok":true}')

    def do_POST(self):
        if self.path != '/predict':
            self.send_error(404)
            return
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if size < 1 or size > 8 * 1024 * 1024:
                self.send_error(413, 'Image must be smaller than 8 MB.')
                return
            image_bytes = self.rfile.read(size)
            result = identify(image_bytes)
            payload = json.dumps(result).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except Exception as error:
            print(f'Image inference error: {error}', file=sys.stderr, flush=True)
            self.send_error(400, 'Could not analyze this image.')

    def log_message(self, format, *args):
        print(f'[model] {format % args}', flush=True)


print(f'Loading local food model on {device}...', flush=True)
server = HTTPServer(('127.0.0.1', PORT), Handler)
print(f'Local food model ready at http://127.0.0.1:{PORT}', flush=True)
server.serve_forever()
