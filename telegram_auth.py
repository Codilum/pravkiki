import time
import secrets
from datetime import datetime, timedelta

import requests

from logger import get_logger
from models import db, TelegramLoginCode

bot_logger = get_logger('telegram_bot')


def format_code(code):
    return f"{code[:3]}-{code[3:6]}-{code[6:]}"


def generate_code():
    return f"{secrets.randbelow(10 ** 9):09d}"


def create_login_code(telegram_username, chat_id):
    TelegramLoginCode.query.filter_by(
        telegram_username=telegram_username,
        is_used=False
    ).update({"is_used": True})
    code = generate_code()
    expires_at = datetime.utcnow() + timedelta(minutes=10)
    login_code = TelegramLoginCode(
        code=code,
        telegram_username=telegram_username,
        chat_id=str(chat_id),
        expires_at=expires_at,
        is_used=False
    )
    db.session.add(login_code)
    db.session.commit()
    return code


def send_message(token, chat_id, text):
    response = requests.post(
        f"https://api.telegram.org/bot{token}/sendMessage",
        data={"chat_id": chat_id, "text": text},
        timeout=30
    )
    response.raise_for_status()


def poll_updates(app, token):
    offset = 0
    while True:
        try:
            response = requests.get(
                f"https://api.telegram.org/bot{token}/getUpdates",
                params={"timeout": 60, "offset": offset},
                timeout=90
            )
            response.raise_for_status()
            data = response.json()
            if not data.get("ok"):
                time.sleep(3)
                continue
            for update in data.get("result", []):
                offset = update.get("update_id", offset) + 1
                message = update.get("message") or {}
                text = message.get("text", "")
                if not text:
                    continue
                if not text.startswith("/start"):
                    continue
                chat = message.get("chat", {})
                chat_id = chat.get("id")
                sender = message.get("from", {})
                telegram_username = sender.get("username")
                if not chat_id:
                    continue
                with app.app_context():
                    if not telegram_username:
                        send_message(
                            token,
                            chat_id,
                            "Укажите username в Telegram и попробуйте снова."
                        )
                        continue
                    code = create_login_code(telegram_username, chat_id)
                send_message(
                    token,
                    chat_id,
                    f"Ваш код для входа: {format_code(code)}"
                )
        except Exception as ex:
            bot_logger.error(f"Ошибка Telegram бота: {ex}")
            time.sleep(5)
