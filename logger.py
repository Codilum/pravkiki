import os
import logging
from logging.handlers import RotatingFileHandler

# Создаем директорию для логов, если ее нет
log_dir = os.path.join(os.path.dirname(__file__), './logs')
if not os.path.exists(log_dir):
    os.makedirs(log_dir)

# Настройка логгера для логов по работе сайта
site_logger = logging.getLogger('site')
site_logger.setLevel(logging.DEBUG)

# Создаем обработчик для ротации файлов
site_handler = RotatingFileHandler(
    os.path.join(log_dir, 'site.log'),
    maxBytes=5*1024*1024,  # 5 MB
    backupCount=5  # Хранить 5 архивных файлов
)
site_handler.setLevel(logging.DEBUG)
site_formater = logging.Formatter(
    '#%(levelname)-3s [%(asctime)s] - %(message)s')
site_handler.setFormatter(site_formater)
site_logger.addHandler(site_handler)

# Настройка логгера для логов по работе поиска
search_logger = logging.getLogger('search')
search_logger.setLevel(logging.DEBUG)

# Создаем обработчик для ротации файлов
search_handler = RotatingFileHandler(
    os.path.join(log_dir, 'search.log'),
    maxBytes=5*1024*1024,  # 5 MB
    backupCount=5  # Хранить 5 архивных файлов
)
search_handler.setLevel(logging.DEBUG)
search_formater = logging.Formatter(
    '#%(levelname)-3s [%(asctime)s] - %(message)s')
search_handler.setFormatter(search_formater)
search_logger.addHandler(search_handler)



telegram_bot = logging.getLogger('search')
telegram_bot.setLevel(logging.DEBUG)

# Создаем обработчик для ротации файлов
search_handler = RotatingFileHandler(
    os.path.join(log_dir, 'search.log'),
    maxBytes=5*1024*1024,  # 5 MB
    backupCount=5  # Хранить 5 архивных файлов
)
search_handler.setLevel(logging.DEBUG)
search_formater = logging.Formatter(
    '#%(levelname)-3s [%(asctime)s] - %(message)s')
search_handler.setFormatter(search_formater)
telegram_bot.addHandler(search_handler)


def get_logger(name):
    if name == 'site':
        return site_logger
    elif name == 'search':
        return search_logger
    elif name == 'telegram_bot':
        return telegram_bot
    else:
        raise ValueError(f"Данного логгера нет: {name}")
