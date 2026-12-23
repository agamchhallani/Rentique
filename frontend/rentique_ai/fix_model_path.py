from pathlib import Path
import shutil
from rentique_ai.config import models_dir

BASE_DIR = Path(__file__).resolve().parent
source = (BASE_DIR / "models" / "text_classifier.joblib").resolve()
target = Path(models_dir()) / "text_classifier.joblib"

def main() -> int:
    print("Trained model:", source)
    print("Service expects:", target)

    if not source.exists():
        print("ERROR: Trained model not found at source.")
        return 1
    if source == target:
        print("Model is already in the expected location.")
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists():
            shutil.copy2(source, target)
            print("Copied model to expected location.")
        else:
            print("Model already exists in the expected location.")

    print("Expected model exists:", target.exists())
    return 0 if target.exists() else 1

if __name__ == "__main__":
    raise SystemExit(main())
