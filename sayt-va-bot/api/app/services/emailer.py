"""Gmail SMTP email service for OTP login, Telegram link alerts, screening PDFs, and clinical reviews."""

from __future__ import annotations

import asyncio
from email.message import EmailMessage
import html
import logging
import os
import smtplib

logger = logging.getLogger("okulist_ai.emailer")


def _resolve_smtp_config() -> tuple[str, int, str, str, str]:
    """Read SMTP settings cleanly from either API settings, Bot settings, or environment."""
    try:
        from app.config import get_settings  # type: ignore[attr-defined]

        cfg = get_settings()
        return (
            cfg.smtp_host,
            int(cfg.smtp_port),
            cfg.smtp_user.strip(),
            cfg.smtp_password.replace(" ", "").strip(),
            cfg.smtp_from_name.strip() or "Okulist AI",
        )
    except Exception:
        pass

    try:
        from app.config import get_bot_settings  # type: ignore[attr-defined]

        bcfg = get_bot_settings()
        return (
            bcfg.smtp_host,
            int(bcfg.smtp_port),
            bcfg.smtp_user.strip(),
            bcfg.smtp_password.replace(" ", "").strip(),
            bcfg.smtp_from_name.strip() or "Okulist AI",
        )
    except Exception:
        pass

    return (
        os.getenv("SMTP_HOST", "smtp.gmail.com"),
        int(os.getenv("SMTP_PORT", "587")),
        os.getenv("SMTP_USER", "").strip(),
        os.getenv("SMTP_PASSWORD", "").replace(" ", "").strip(),
        os.getenv("SMTP_FROM_NAME", "Okulist AI").strip() or "Okulist AI",
    )


def is_smtp_configured() -> bool:
    _, _, user, password, _ = _resolve_smtp_config()
    return bool(user and password)


def send_email_sync(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    attachments: list[tuple[str, bytes, str]] | None = None,
) -> bool:
    """Send an email synchronously via STARTTLS SMTP (returns False if unconfigured or delivery fails)."""
    host, port, user, password, from_name = _resolve_smtp_config()
    recipient = to_email.strip().lower()
    if not user or not password or "@" not in recipient:
        return False

    msg = EmailMessage()
    msg["From"] = f"{from_name} <{user}>"
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.set_content(text_body, subtype="plain", charset="utf-8")
    msg.add_alternative(html_body, subtype="html", charset="utf-8")

    for filename, data, mime in attachments or []:
        maintype, _, subtype = mime.partition("/")
        msg.add_attachment(
            data,
            maintype=maintype or "application",
            subtype=subtype or "octet-stream",
            filename=filename,
        )

    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=15) as server:
                server.ehlo()
                server.login(user, password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=15) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(user, password)
                server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("SMTP send failed to %s: %s", recipient, exc)
        return False


async def send_email_async(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    attachments: list[tuple[str, bytes, str]] | None = None,
) -> bool:
    """Non-blocking wrapper around SMTP email delivery."""
    return await asyncio.to_thread(
        send_email_sync,
        to_email,
        subject,
        html_body,
        text_body,
        attachments,
    )


def _wrap_html(title: str, body_html: str) -> str:
    return (
        "<div style=\"font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;"
        "padding:24px;background:#f4faf8;border-radius:16px;color:#0f241f;\">"
        "<div style=\"font-size:18px;font-weight:700;color:#0d9488;margin-bottom:12px;\">"
        "👁 Okulist AI</div>"
        f"<h2 style=\"margin:0 0 12px;font-size:20px;\">{html.escape(title)}</h2>"
        f"{body_html}"
        "<hr style=\"border:none;border-top:1px solid #d5e8e2;margin:20px 0;\"/>"
        "<p style=\"font-size:12px;color:#5d746e;margin:0;\">"
        "Okulist AI — ko‘rish skriningi tizimi. Ushbu xat avtomatik yuborildi. Tibbiy tashxis emas."
        "</p></div>"
    )


async def send_otp_email(to_email: str, code: str, expire_minutes: int, lang: str = "uz-latn") -> bool:
    is_ru = lang == "ru"
    subject = "Okulist AI — Код подтверждения" if is_ru else "Okulist AI — Tasdiqlash kodi"
    title = "Код входа в Okulist AI" if is_ru else "Okulist AI tasdiqlash kodi"
    intro = (
        f"Ваш одноразовый код действует {expire_minutes} минут:"
        if is_ru
        else f"Bir martalik tasdiqlash kodingiz {expire_minutes} daqiqa amal qiladi:"
    )
    body_html = (
        f"<p style=\"font-size:14px;\">{html.escape(intro)}</p>"
        f"<div style=\"font-size:30px;font-weight:800;letter-spacing:6px;color:#0d9488;"
        f"background:#ffffff;border:1px solid #cce3dc;border-radius:12px;padding:14px 20px;"
        f"display:inline-block;margin:8px 0;\">{html.escape(code)}</div>"
    )
    text_body = f"Okulist AI: {code} ({expire_minutes} min)"
    return await send_email_async(to_email, subject, _wrap_html(title, body_html), text_body)


async def send_telegram_linked_email(to_email: str, tg_label: str, lang: str = "uz-latn") -> bool:
    is_ru = lang == "ru"
    subject = (
        "Okulist AI — Аккаунт связан с @okulistAI_bot"
        if is_ru
        else "Okulist AI — @okulistAI_bot bilan muvaffaqiyatli ulandi"
    )
    title = "Telegram аккаунт привязан ✓" if is_ru else "Telegram hisobingiz ulandi ✓"
    msg = (
        f"Ваш профиль Okulist AI успешно связан с Telegram ({tg_label}). Теперь отчёты, PDF и заключения проверяющего будут приходить и в бот, и на ваш Gmail."
        if is_ru
        else f"Okulist AI profilingiz Telegram ({tg_label}) bilan muvaffaqiyatli ulandi. Endi test natijalari, PDF hisobotlar va Tekshiruvchi xulosalari ham botga, ham Gmail manzilingizga yuboriladi."
    )
    body_html = f"<p style=\"font-size:14px;line-height:1.55;\">{html.escape(msg)}</p>"
    return await send_email_async(to_email, subject, _wrap_html(title, body_html), msg)


async def send_screening_result_email(
    to_email: str,
    patient_name: str,
    overall: str,
    summary_text: str,
    pdf_bytes: bytes | None = None,
    pdf_filename: str | None = None,
    source_label: str = "Okulist AI",
    lang: str = "uz-latn",
) -> bool:
    is_ru = lang == "ru"
    subject = (
        f"Okulist AI — Результат скрининга ({overall.upper()})"
        if is_ru
        else f"Okulist AI — Skrining natijasi va PDF hisobot ({overall.upper()})"
    )
    title = (
        f"{source_label}: Результат скрининга"
        if is_ru
        else f"{source_label}: Ko‘rish skriningi natijasi"
    )
    body_html = (
        f"<p style=\"font-size:14px;\"><strong>{'Пациент' if is_ru else 'Foydalanuvchi'}:</strong> "
        f"{html.escape(patient_name or 'Foydalanuvchi')}<br/>"
        f"<strong>{'Статус' if is_ru else 'Holat'}:</strong> "
        f"<span style=\"text-transform:uppercase;font-weight:700;color:#0d9488;\">{html.escape(overall)}</span></p>"
        f"<p style=\"font-size:14px;line-height:1.55;background:#ffffff;padding:12px 14px;"
        f"border-radius:10px;border:1px solid #d5e8e2;\">{html.escape(summary_text)}</p>"
        + (
            "<p style=\"font-size:13px;color:#0f766e;font-weight:600;\">📄 "
            + ("Подробный PDF-отчёт прикреплён к письму." if is_ru else "To‘liq PDF hisobot xatga ilova qilindi.")
            + "</p>"
            if pdf_bytes
            else ""
        )
    )
    text_body = f"{title}\n{patient_name} | {overall.upper()}\n\n{summary_text}"
    attachments = [(pdf_filename or "okulist_ai_hisobot.pdf", pdf_bytes, "application/pdf")] if pdf_bytes else None
    return await send_email_async(to_email, subject, _wrap_html(title, body_html), text_body, attachments=attachments)


async def send_clinical_review_email(
    to_email: str,
    patient_name: str,
    reviewer_name: str,
    review_status: str,
    clinical_note: str,
    lang: str = "uz-latn",
) -> bool:
    is_ru = lang == "ru"
    status_labels = {
        "reviewed": ("Ko‘rib chiqildi", "Проверено"),
        "retest_requested": ("Qayta tekshiruv tavsiya qilindi", "Рекомендован повторный тест"),
        "appointment_recommended": ("Shifokor ko‘rigiga yozilish tavsiya qilindi", "Рекомендован очный приём"),
        "closed": ("Murojaat yopildi", "Обращение закрыто"),
    }
    st_label = status_labels.get(review_status, (review_status, review_status))[1 if is_ru else 0]
    subject = (
        "Okulist AI — Заключение проверяющего готово"
        if is_ru
        else "Okulist AI — Tekshiruvchi xulosasi va tavsiyasi"
    )
    title = "Заключение проверяющего" if is_ru else "Tekshiruvchi xulosasi"
    body_html = (
        f"<p style=\"font-size:14px;\"><strong>{'Пациент' if is_ru else 'Bemor'}:</strong> {html.escape(patient_name)}<br/>"
        f"<strong>{'Проверяющий' if is_ru else 'Mas’ul'}:</strong> {html.escape(reviewer_name)}<br/>"
        f"<strong>{'Решение' if is_ru else 'Xulosa holati'}:</strong> "
        f"<span style=\"color:#0d9488;font-weight:700;\">{html.escape(st_label)}</span></p>"
        f"<div style=\"font-size:14px;line-height:1.55;background:#ffffff;padding:14px;"
        f"border-radius:10px;border:1px solid #d5e8e2;\">{html.escape(clinical_note)}</div>"
    )
    text_body = f"{title}\n{patient_name} | {reviewer_name}\n{st_label}\n\n{clinical_note}"
    return await send_email_async(to_email, subject, _wrap_html(title, body_html), text_body)


async def send_password_changed_email(to_email: str, lang: str = "uz-latn") -> bool:
    is_ru = lang == "ru"
    subject = "Okulist AI — Пароль обновлён" if is_ru else "Okulist AI — Parol yangilandi"
    title = "Пароль аккаунта изменён" if is_ru else "Hisob paroli yangilandi ✓"
    msg = (
        "Пароль для вашего профиля Okulist AI успешно обновлён."
        if is_ru
        else "Okulist AI profilingiz uchun parol muvaffaqiyatli o‘zgartirildi. Endi email va parol orqali ham kirishingiz mumkin."
    )
    body_html = f"<p style=\"font-size:14px;line-height:1.55;\">{html.escape(msg)}</p>"
    return await send_email_async(to_email, subject, _wrap_html(title, body_html), msg)
