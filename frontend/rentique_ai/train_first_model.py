import sys
from pathlib import Path
import pandas as pd
from rentique_ai import text_classifier as tc
from rentique_ai import config

def _col(df: pd.DataFrame, name: str) -> pd.Series:
    return df[name].fillna("").astype(str) if name in df else pd.Series([""] * len(df), index=df.index)

def main() -> None:
    base_dir = Path(__file__).resolve().parent
    csv_path = base_dir / "datasets" / "productsclassified.csv"
    if not csv_path.exists():
        csv_path = Path("datasets/productsclassified.csv")
    if not csv_path.exists():
        sys.exit(f"ERROR: Dataset not found at {csv_path}")

    df = pd.read_csv(csv_path)

    df["rentique_title"] = _col(df, "name")
    df["rentique_description"] = (
        _col(df, "description") + " " +
        _col(df, "fit") + " " +
        _col(df, "fitinfo") + " " +
        _col(df, "fulldescription")
    )
    df["rentique_label"] = _col(df, "Classification")
    df["rentique_group"] = _col(df, "itemid")

    df = df[
        (df["rentique_title"].str.strip() != "") &
        (df["rentique_label"].str.strip() != "") &
        (df["rentique_group"].str.strip() != "")
    ].copy()

    print("Usable rows:", len(df))
    print("Unique categories:", df["rentique_label"].nunique())
    print("Sample categories:", df["rentique_label"].value_counts().head(15).to_dict())

    labelled = tc.load_labelled(
        df,
        "rentique_title",
        "rentique_description",
        "rentique_label",
        "rentique_group",
    )

    report = tc.evaluate(labelled)
    print("Evaluation:", report)

    saved = tc.train_and_save(
        labelled,
        config.models_dir(),
        {"source_file": csv_path.name, "eval": report.get("model")},
    )
    print("TRAINING RESULT:", saved)

if __name__ == "__main__":
    main()
