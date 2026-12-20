"""Interactive setup for four private service credentials. No arguments or key output."""

import getpass
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import warnings

import httpx

TARGET = Path(__file__).resolve().parents[2] / ".env.ai.local"
SLOTS = {
    "AI_API_KEY": "Gemini 1 - ovoz va yordam",
    "EYE_VISION_API_KEY": "Gemini 2 - skaner",
    "GROQ_STT_API_KEY": "Groq 1 - ovoz",
    "GROQ_API_KEY": "Groq 2 - umumiy yordam",
}


def validate(name: str, value: str) -> None:
    if (name not in SLOTS or not re.fullmatch(r"[A-Za-z0-9_.-]{20,256}", value)
            or name.startswith("GROQ") != value.startswith("gsk_")
            or (not name.startswith("GROQ") and not value.startswith(("AQ.", "AIza")))):
        raise ValueError("Kalit turi yoki formati mos kelmadi.")


def check(name: str, value: str) -> int:
    """Fetch only model metadata. This does not prove generation quota."""
    validate(name, value)
    if name.startswith("GROQ"):
        url = "https://api.groq.com/openai/v1/models"
        headers = {"Authorization": "Bearer " + value}
    else:
        url = "https://generativelanguage.googleapis.com/v1beta/models"
        headers = {"x-goog-api-key": value}
    try:
        return httpx.get(url, headers=headers, timeout=8.0, follow_redirects=False, trust_env=False).status_code
    except httpx.HTTPError:
        return 0


def save(path: Path, values: dict[str, str]) -> None:
    if values.keys() != SLOTS.keys():
        raise ValueError("To'rtta kalit kerak.")
    for name, key in values.items():
        validate(name, key)
    # Never overwrite .env. Keep the temporary file in the same ignored directory.
    if path.name != ".env.ai.local" or path.is_symlink():
        raise ValueError("Fayl nomi mos kelmadi.")
    fd, temp = tempfile.mkstemp(prefix=".env.ai-", suffix=".local", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            if os.name == "nt":
                # Grant only the current account access before writing anything.
                system = Path(os.environ["SystemRoot"]) / "System32"
                owner = subprocess.check_output([system / "whoami.exe", "/user", "/fo", "csv", "/nh"])
                sid = re.search(rb"S-1-[0-9-]+", owner)
                if not sid:
                    raise OSError("Windows SID")
                subprocess.run(
                    [system / "icacls.exe", temp, "/inheritance:r", "/grant:r", "*" + sid[0].decode() + ":(F)"],
                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True,
                )
            f.write("AI_PROVIDER=gemini\nAI_API_URL=\nEYE_VISION_PROVIDER=gemini\n")
            for name in SLOTS:
                f.write(f"{name}={values[name]}\n")
        os.replace(temp, path)
    finally:
        Path(temp).unlink(missing_ok=True)


def main() -> int:
    if not sys.stdin.isatty() or not sys.stdout.isatty() or len(sys.argv) != 1:
        print("Faqat interaktiv terminalda, argumentsiz oching.")
        return 1
    warnings.simplefilter("error", getpass.GetPassWarning)
    print("Okulist AI | Yangi kalitlar\n")
    print("Chatga yuborilgan kalitlarni qayta ishlatmang. Yozayotganingizda kalit ko'rinmaydi.")
    print("Har biridan keyin Enter bosing. Bekor qilish uchun Ctrl+C bosing.")
    print("Kalitlar kompyuterda .env.ai.local faylida saqlanadi. Jonli server o'zgarmaydi.")
    if TARGET.exists() and input("Oldingi to'rtta mahalliy kalit almashtirilsinmi? [ha/yo'q] ").strip().lower() != "ha":
        return 1
    values = {}
    for name, label in SLOTS.items():
        while True:
            key = getpass.getpass(label + " > ").strip()
            try:
                validate(name, key)
            except ValueError:
                print("Kalit formati mos kelmadi. Shu katakni qayta kiriting.")
                continue
            values[name] = key
            break
    if input("Kalitlarni Google va Groq rasmiy xizmatida tekshirishga rozimisiz? [ha/yo'q] ").strip().lower() == "ha":
        for name, key in values.items():
            status = check(name, key)
            print(SLOTS[name], "HTTP " + str(status) if status else "Ulanib bo'lmadi")
            if status != 200:
                print("Kalit tasdiqlanmadi. Mahalliy sozlamalar o'zgarmadi.")
                return 1
        print("Model ro'yxati ochildi. Bu tahlil kvotasini tasdiqlamaydi.")
    save(TARGET, values)
    print("Saqlandi. Chatga faqat 'tayyor' deb yozing.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (KeyboardInterrupt, EOFError, getpass.GetPassWarning, OSError, subprocess.SubprocessError, ValueError):
        print("\nSaqlandi degan tasdiq olinmadi. Kalitlarni chatga yubormang.")
        sys.exit(1)
