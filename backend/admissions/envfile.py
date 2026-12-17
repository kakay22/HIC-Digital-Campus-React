"""Small, dependency-free helper for editing backend/.env safely."""

from pathlib import Path


def format_value(value):
    value = str(value)
    needs_quotes = any(ch in value for ch in ' <>#"\'')
    if needs_quotes:
        value = '"' + value.replace('"', "'") + '"'
    return value


def upsert_env(path, values):
    """
    Set KEY=value lines in `path`, creating the file if needed.

    - An existing uncommented KEY= line is replaced in place.
    - Missing keys are appended.
    - Every other line (comments, other settings) is left exactly as it was.
    """
    path = Path(path)
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    pending = dict(values)
    out = []

    for line in lines:
        stripped = line.strip()
        key = stripped.split("=", 1)[0].strip() if "=" in stripped and not stripped.startswith("#") else None

        if key in pending:
            out.append(f"{key}={format_value(pending.pop(key))}")
        else:
            out.append(line)

    if pending:
        if out and out[-1].strip():
            out.append("")
        out.append("# Added by `manage.py setup_email`")
        out.extend(f"{k}={format_value(v)}" for k, v in pending.items())

    path.write_text("\n".join(out) + "\n", encoding="utf-8")
