"""Unicode PDF screening report generator using fpdf2."""

from datetime import datetime
from functools import lru_cache
import io
from pathlib import Path
from typing import Any

from fpdf import FPDF

LOGO_PATH = Path(__file__).resolve().parent.parent / "data" / "logo.png"
# PDF'da logotip 17 mm (~256 px 380 dpi da). Asl fayl 1254x1254 RGBA: har PDF'da uni to'liq o'lchamda
# qayta siqish ~150 ms (serverda bir necha barobar ko'p) va PDF'ga ~200 KB qo'shardi.
LOGO_PX = 256


@lru_cache(maxsize=1)
def _logo_png_bytes() -> bytes | None:
    """Logotipni bir marta kichraytirib, oq fonga yotqizib keshlaydi (PDF'da u baribir oq badge ustida)."""
    if not LOGO_PATH.exists():
        return None
    from PIL import Image

    with Image.open(LOGO_PATH) as src:
        img = src.convert("RGBA")
    img.thumbnail((LOGO_PX, LOGO_PX), Image.LANCZOS)
    flat = Image.new("RGB", img.size, (255, 255, 255))
    flat.paste(img, mask=img.getchannel("A"))
    buf = io.BytesIO()
    flat.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _find_unicode_font() -> tuple[Path | None, Path | None]:
    """Locate a TTF font supporting Uzbek Latin (o', g') and Cyrillic characters."""
    candidates = [
        (
            Path("C:/Windows/Fonts/arial.ttf"),
            Path("C:/Windows/Fonts/arialbd.ttf"),
        ),
        (
            Path("C:/Windows/Fonts/segoeui.ttf"),
            Path("C:/Windows/Fonts/segoeuib.ttf"),
        ),
        (
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        ),
        (
            Path("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"),
            Path("/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"),
        ),
    ]
    for regular, bold in candidates:
        if regular.exists():
            return regular, bold if bold.exists() else regular
    return None, None


def _sanitize_ascii(text: str) -> str:
    return text.encode("latin-1", "replace").decode("latin-1")


def generate_session_pdf(
    session_id: str,
    profile_name: str,
    birth_year: int | None,
    uses_glasses: bool | None,
    distance_mm: int | None,
    input_mode: str,
    evaluation: dict[str, Any],
    results_list: list[dict[str, Any]],
) -> bytes:
    """Build a 1-2 page Unicode PDF screening summary report."""
    pdf = FPDF()
    pdf.set_margins(14, 14, 14)
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    reg_font, bold_font = _find_unicode_font()
    use_unicode = reg_font is not None
    if use_unicode and reg_font and bold_font:
        pdf.add_font("KozimFont", "", str(reg_font))
        pdf.add_font("KozimFont", "B", str(bold_font))
        font_family = "KozimFont"
    else:
        font_family = "Helvetica"

    def txt(value: str) -> str:
        return value if use_unicode else _sanitize_ascii(value)

    def line_cell(h: float, text_val: str) -> None:
        pdf.set_x(pdf.l_margin)
        pdf.cell(pdf.epw, h, txt(text_val), new_x="LMARGIN", new_y="NEXT")

    def para(h: float, text_val: str, fill: bool = False) -> None:
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(pdf.epw, h, txt(text_val), fill=fill)

    # Header with crisp white logo badge + brand title
    pdf.set_fill_color(15, 118, 110)
    pdf.rect(0, 0, 210, 30, style="F")
    text_x = 14
    try:
        logo_png = _logo_png_bytes()
    except Exception:
        logo_png = None
    if logo_png:
        pdf.set_fill_color(255, 255, 255)
        pdf.rect(14, 5, 20, 20, style="F")
        try:
            pdf.image(io.BytesIO(logo_png), x=15.5, y=6.5, w=17, h=17)
            text_x = 38
        except Exception:
            text_x = 14

    pdf.set_text_color(255, 255, 255)
    pdf.set_font(font_family, "B", 17)
    pdf.set_xy(text_x, 7)
    pdf.cell(pdf.epw - (text_x - 14), 8, txt("Okulist AI — ko'rish skrining hisoboti"))
    pdf.set_font(font_family, "", 9)
    pdf.set_xy(text_x, 17)
    pdf.cell(
        pdf.epw - (text_x - 14),
        6,
        txt(
            f"Hisobot ID: {session_id[:8]}  |  Sana: {datetime.now().strftime('%Y-%m-%d %H:%M')}"
        ),
    )

    pdf.set_text_color(15, 31, 34)
    pdf.set_xy(pdf.l_margin, 36)

    # Disclaimer banner
    pdf.set_fill_color(254, 243, 199)
    pdf.set_font(font_family, "B", 10)
    para(
        6,
        evaluation.get("disclaimer", "Bu tibbiy tashxis emas, dastlabki skrining."),
        fill=True,
    )
    pdf.ln(4)

    # Profile & test conditions
    pdf.set_font(font_family, "B", 11)
    line_cell(7, "Foydalanuvchi va shartlar")
    pdf.set_font(font_family, "", 10)
    glasses_str = (
        "Ha" if uses_glasses else ("Yo'q" if uses_glasses is False else "Ko'rsatilmagan")
    )
    age_str = str(datetime.now().year - birth_year) if birth_year else "Ko'rsatilmagan"
    line_cell(
        6,
        f"Profil: {profile_name or 'Foydalanuvchi'}  |  Yosh: {age_str}  |  Ko'zoynak: {glasses_str}",
    )
    line_cell(6, f"Masofa: {distance_mm or 1000} mm  |  Javob usuli: {input_mode}")
    sess_kind = evaluation.get("session_kind", "combined")
    calib = evaluation.get("calibration_method", "estimated")
    rule_ver = evaluation.get("rule_version", "1.2.0")
    line_cell(6, f"Test turi: {sess_kind}  |  Kalibrlash: {calib}  |  Qoida versiyasi: v{rule_ver}")
    pdf.ln(4)

    # Doctor clinical review if approved
    review = evaluation.get("clinical_review")
    if review:
        pdf.set_fill_color(224, 242, 254)
        pdf.set_font(font_family, "B", 10)
        line_cell(6.5, f"Shifokor qaydi: {review.get('doctor_name', '')} ({review.get('updated_at', '')})")
        pdf.set_font(font_family, "", 9.5)
        para(5.5, f"Holat: {review.get('review_status')} — {review.get('clinical_note', '')}", fill=True)
        pdf.ln(3)

    # Overall summary
    overall = str(evaluation.get("overall", "green")).upper()
    pdf.set_font(font_family, "B", 12)
    line_cell(7, f"Umumiy holat: {overall}")
    pdf.set_font(font_family, "", 10)
    para(6, evaluation.get("summary_text", ""))
    pdf.ln(3)

    # AI analysis box (based on tested letters & color plates)
    ai_text = str(evaluation.get("ai_explanation") or "").strip()
    if ai_text:
        pdf.set_fill_color(236, 253, 245)
        pdf.set_font(font_family, "B", 10.5)
        line_cell(6.5, "AI Tahlil (Harf va Rang Natijalari Bo'yicha)")
        pdf.set_font(font_family, "", 9.5)
        para(5.5, ai_text, fill=True)
        pdf.ln(3)

    # Eye metrics
    eye_metrics = evaluation.get("eye_metrics") or {}
    if eye_metrics:
        pdf.set_font(font_family, "B", 11)
        line_cell(7, "Ko'rish o'tkirligi ko'rsatkichlari")
        pdf.set_font(font_family, "", 10)
        for eye_code, m in eye_metrics.items():
            label = "O'ng ko'z (OD)" if eye_code == "OD" else "Chap ko'z (OS)"
            line_cell(
                6,
                f"• {label}: o'nlik {m.get('decimal')}  |  logMAR {m.get('logmar')}  |  Snellen {m.get('snellen')}",
            )
        pdf.ln(3)

    # Other tests summary
    extra_tests = [r for r in results_list if r.get("test_code") not in ("va", "va_letters")]
    if extra_tests:
        pdf.set_font(font_family, "B", 11)
        line_cell(7, "Qo'shimcha skrining testlari")
        pdf.set_font(font_family, "", 10)
        for r in extra_tests:
            code = r.get("test_code", "")
            sev = r.get("severity") or "-"
            score = r.get("score") or {}
            if code == "eye_photo":
                from app.services.rules import EYE_SIGN_NAMES

                fs = (r.get("payload") or {}).get("findings") or []
                marked = [
                    EYE_SIGN_NAMES.get(f.get("id"), (f.get("id"), ""))[0]
                    + (" (shifokorga)" if f.get("level") == "attention" else " (e'tibor)")
                    for f in fs
                    if isinstance(f, dict) and f.get("level") in ("attention", "borderline")
                ]
                text = ", ".join(marked) if marked else "tashqi belgi topilmadi"
                para(5.5, f"• Ko'z rasmi tahlili (tashxis emas): {text}")
                continue
            line_cell(6, f"• {code.upper()} ({r.get('eye', 'OU')}): daraja={sev}, natija={score}")
        pdf.ln(3)

    # Advice cards
    cards = evaluation.get("cards") or []
    if cards:
        pdf.set_font(font_family, "B", 11)
        line_cell(7, "Kamchiliklar va tavsiyalar")
        for c in cards:
            pdf.set_font(font_family, "B", 10)
            para(5.5, f"- {c.get('what_detected', '')}")
            pdf.set_font(font_family, "", 9.5)
            para(5, f"  Mazmuni: {c.get('what_it_could_mean', '')}")
            for act in c.get("actions", []):
                para(5, f"    * {act}")
            line_cell(
                5,
                f"  Muddat: {c.get('timeframe', '')}  |  Mutaxassis: {c.get('specialist', '')}",
            )
            pdf.ln(2)

    return bytes(pdf.output())
