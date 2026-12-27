"""
Mirror frontend/ into docs/ for GitHub Pages deployment.
Preserves docs/.nojekyll so GitHub Pages serves all static files without Jekyll.

Usage:
    python scripts/sync_docs.py
"""

import os
import shutil

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")
DOCS_DIR = os.path.join(ROOT_DIR, "docs")


def sync_docs():
    if not os.path.isdir(FRONTEND_DIR):
        raise FileNotFoundError(f"Frontend directory not found: {FRONTEND_DIR}")

    os.makedirs(DOCS_DIR, exist_ok=True)

    # Remove everything in docs/ except .nojekyll
    for entry in os.listdir(DOCS_DIR):
        if entry == ".nojekyll":
            continue
        target = os.path.join(DOCS_DIR, entry)
        if os.path.isdir(target):
            shutil.rmtree(target)
        else:
            os.remove(target)

    # Copy all files and subdirectories from frontend/ to docs/
    copied_count = 0
    for root, dirs, files in os.walk(FRONTEND_DIR):
        rel = os.path.relpath(root, FRONTEND_DIR)
        dest_root = DOCS_DIR if rel == "." else os.path.join(DOCS_DIR, rel)
        os.makedirs(dest_root, exist_ok=True)
        for name in files:
            src_file = os.path.join(root, name)
            dst_file = os.path.join(dest_root, name)
            shutil.copy2(src_file, dst_file)
            copied_count += 1

    # Ensure .nojekyll always exists for GitHub Pages
    nojekyll_path = os.path.join(DOCS_DIR, ".nojekyll")
    if not os.path.exists(nojekyll_path):
        open(nojekyll_path, "a", encoding="utf-8").close()

    print(f"Synced {copied_count} files from frontend/ -> docs/ (preserved .nojekyll).")


if __name__ == "__main__":
    sync_docs()
