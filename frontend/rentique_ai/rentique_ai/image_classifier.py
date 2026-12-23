"""Image category classifier: transfer learning (MobileNetV3-Large pretrained on ImageNet).
Requires torch + torchvision (see optional entries in requirements.txt). UNTESTED in the authoring environment (torch not installable there).
Scores are raw softmax outputs, NOT calibrated probabilities.
"""
from __future__ import annotations
import io
from pathlib import Path

MODEL_FILE = "image_classifier.pt"
IMG_SIZE = 224
MEAN, STD = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)

def _torch():
    try:
        import torch, torchvision  # noqa
        return torch, torchvision
    except ImportError as e:
        raise RuntimeError("torch/torchvision not installed. See requirements.txt") from e

def build_model(n_classes: int, pretrained: bool):
    torch, tv = _torch()
    w = tv.models.MobileNet_V3_Large_Weights.IMAGENET1K_V2 if pretrained else None
    m = tv.models.mobilenet_v3_large(weights=w)
    m.classifier[-1] = torch.nn.Linear(m.classifier[-1].in_features, n_classes)
    return m

def transforms(train: bool):
    _, tv = _torch(); T = tv.transforms
    if train:
        return T.Compose([T.RandomResizedCrop(IMG_SIZE, scale=(0.6, 1.0)), T.RandomHorizontalFlip(),
                          T.ColorJitter(0.2, 0.2, 0.2), T.ToTensor(), T.Normalize(MEAN, STD)])
    return T.Compose([T.Resize(256), T.CenterCrop(IMG_SIZE), T.ToTensor(), T.Normalize(MEAN, STD)])

class ImageCategorizer:
    def __init__(self, models_dir, review_below=0.5, review_margin=0.15):
        torch, _ = _torch()
        blob = torch.load(Path(models_dir) / MODEL_FILE, map_location="cpu", weights_only=True)
        self.classes, self.meta = blob["classes"], blob.get("meta", {})
        self.model = build_model(len(self.classes), pretrained=False)
        self.model.load_state_dict(blob["state_dict"]); self.model.eval()
        self.tf = transforms(False); self.review_below, self.review_margin = review_below, review_margin

    def predict(self, image_bytes: bytes, top_k=3) -> dict:
        torch, _ = _torch(); from PIL import Image, ImageOps
        Image.MAX_IMAGE_PIXELS = 25_000_000
        with Image.open(io.BytesIO(image_bytes)) as im:
            img = ImageOps.exif_transpose(im).convert("RGB")
        with torch.no_grad():
            p = torch.softmax(self.model(self.tf(img).unsqueeze(0)), 1)[0]
        k = max(1, min(int(top_k or 1), len(self.classes)))
        v, i = torch.topk(p, k)
        alts = [{"label": self.classes[j], "score": round(float(s), 4)} for s, j in zip(v, i)]
        margin = alts[0]["score"] - (alts[1]["score"] if len(alts) > 1 else 0)
        return {"category": alts[0]["label"], "score": alts[0]["score"], "score_is_calibrated_probability": False,
                "alternatives": alts[1:],
                "manual_review_recommended": bool(alts[0]["score"] < self.review_below or margin < self.review_margin),
                "supported_categories": self.classes, "model_info": self.meta}
