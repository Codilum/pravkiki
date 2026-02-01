# config.py
import os


class Config:
    SECRET_KEY = '9eff71591b83cb4e54adbe75c879e21ccbee47d0d3d5a3a4'
    REMEMBER_COOKIE_DURATION = 2592000  # 30 дней в секундах
    PERMANENT_SESSION_LIFETIME = 2592000  # 30 дней в секундах
    TELEGRAM_BOT_TOKEN = '8554507246:AAHbLM8aadSaJV5ifY4yFtHVjTgW-kSJu_4'


API_KEY = 'https://xmlstock.com/yandex/xml/?user=11794&key=fa2f040ef59b56f4a93125f156441c68'

NAME_REGIONS = {
    'Москва и Московская область': 1,
    'Санкт-Петербург': 2,
    'SPB': 2,
    'Москва': 213,
    'MSK': 213,
    'Санкт-Петербург и Ленинградская область': 10174
}

# уфа 172