# Python библиотеки
import random
import datetime
from time import sleep

# Мои модули
import config
from logger import get_logger
from models import Site, Phrase, Analyze

# Сторонние библиотеки
import requests
from flask import current_app
from bs4 import BeautifulSoup


searchLogger = get_logger('search')


class SearchEngine:
    """ Поисковая выдача Яндекса """

    def __init__(self, **kwargs):
        self.api_key_url = kwargs.get('api_key_url')
        self.max_results = kwargs.get('max_results')

    def get_normalized_domain(self, domain):
        """ Возвращаем список вариаций домена с www и без него """
        if domain.startswith('http://'):
            domain = domain[7:]
        elif domain.startswith('https://'):
            domain = domain[8:]

        if domain.startswith('www.'):
            return [domain, domain[4:]]
        else:
            return [f'www.{domain}', domain]

    def get_search_results(self, phrase, page, geo):
        """ Возвращаем результаты поисковой выдачи.
            Список словарей:
                - domain
                - url
        """
        params = {'query': phrase, 'lr': geo, 'sortby': 'rlv', 'page': page}
        try:
            response = requests.get(
                self.api_key_url, params=params, timeout=10)
            response.raise_for_status()
        except requests.RequestException as ex:
            searchLogger.error(f'Ошибка при запросе: {params}\t{ex}')
            return []

        if 500 <= response.status_code < 600:
            for _ in range(3):
                sleep(2)
                try:
                    response = requests.get(
                        self.api_key_url, params=params, timeout=10)
                    response.raise_for_status()
                    if response.status_code < 500:
                        break
                except requests.RequestException as ex:
                    searchLogger.error(
                        f'Для фразы {phrase} Ошибка при повторном запросе: {params}\t{ex}')
                    return []

        xml_answer = response.text
        soup_answer = BeautifulSoup(xml_answer, features="xml")
        if soup_answer.find('error'):
            error_message = soup_answer.find('error').text
            searchLogger.error(
                f'Для фразы {phrase} Ошибка в ответе: {error_message}')
            return []

        search_results = []
        for group in soup_answer.find_all('group'):
            search_results.append({
                'domain': group.find('domain').text.lower(),
                'href': group.find('url').text
            })
        return search_results

    def find_domain_position(self, phrase, geo, domain):
        """ Возвращаем кортеж из позиции домена и ссылки домена """
        normalized_domain = self.get_normalized_domain(domain)
        current_result, page = 0, 0
        while self.max_results > current_result:
            search_results = self.get_search_results(phrase, page, geo)
            if not search_results:
                break
            for i, item_search_result in enumerate(search_results):
                if self.max_results >= current_result:
                    current_result += 1
                    if item_search_result['domain'] in normalized_domain:
                        searchLogger.info(
                            f'Для фразы {phrase} найден домен {domain} на позиции {i + 1 + len(search_results) * page}')
                        return i + 1 + len(search_results) * page, item_search_result['href']
            page += 1
        searchLogger.info(f'Для фразы {phrase} домен {domain} не найден')
        return None, None

    def update_positions(self):
        try:
            """ Обновляем позиции фраз в базе данных """
            with current_app.app_context():  # Используем контекст приложения
                phrases = Phrase.get_phrases_with_status('пуск')
                phrase_ids = []
                sites = Site.get_all_sites()
                site_dict = {site.id: site for site in sites}

                for phrase in phrases:
                    # Check if the phrase was already checked in the last 24 hours
                    last_analysis = Analyze.query.filter_by(phrase_id=phrase.id).order_by(
                        Analyze.dateOfCreation.desc()).first()
                    
                    if last_analysis and last_analysis.dateOfCreation:
                        # timezone-aware comparison if needed, but here we assume local/naive since it's sqlite and defaults
                        if datetime.datetime.now() - last_analysis.dateOfCreation < datetime.timedelta(days=1):
                            continue

                    site = site_dict.get(phrase.site_id)
                    updateStatus = self.get_phrase_position(
                        phrase=phrase,
                        site=site
                    )
                    if updateStatus['status'] == 'success':
                        phrase_ids.append(phrase.id)
                    sleep(2)
                return {'status': 'success', 'message': f'Обновили позиции для {phrase_ids}'}
        except Exception as e:
            searchLogger.error(f'Ошибка при обновлении позиций: {e}')
            return {'status': 'error', 'message': 'Ошибка при обновлении позиций'}

    def get_phrase_position(self, phrase, site):
        """ Получаем информацию о фразе и её позиции """
        try:
            region = site.region
            geo = config.NAME_REGIONS.get(region, None)

            domain = site.siteName
            position, link = self.find_domain_position(
                phrase.phraseText, geo, domain)

            last_analysis = Analyze.query.filter_by(phrase_id=phrase.id).order_by(
                Analyze.dateOfCreation.desc()).first()

            position_before = last_analysis.position_after if last_analysis else 101
            position_after = position
            if position is None:
                position_after = 102

            Analyze.add_analysis(
                phrase.id, position_before, position_after)

            searchLogger.info(
                f'Обновлены позиции фразы {phrase.phraseText} -- {phrase.id}: {position_before} -> {position_after}')

            return {
                'status': 'success',
                'phraseID': phrase.id,
                'phraseText': phrase.phraseText,
                'siteDomain': domain,
                'geo': geo,
                'position': position,
                'link': link
            }
        except Exception as e:
            searchLogger.error(
                f'Ошибка при обновлении позиции - {phrase.phraseText} -- {phrase.id}: {e} ')
            return {
                'status': 'error',
                'phraseID': phrase.id,
            }

    def express_analysis(self, site, phrase_text):
        """ Получаем информацию о фразе и её позиции """
        try:
            region = site.region
            geo = config.NAME_REGIONS.get(region, None)

            domain = site.siteName
            position, link = self.find_domain_position(
                phrase_text, geo, domain)

            searchLogger.info(
                f'"Экспресс анализ позиции фразы {phrase_text}: {position}')

            return {
                'status': 'success',
                'phraseText': phrase_text,
                'siteDomain': domain,
                'geo': geo,
                'position': position,
                'link': link
            }
        except Exception as e:
            searchLogger.error(
                f'Ошибка при экспресс анализе позиции - {phrase_text}: {e} ')
            return {
                'status': 'error',
                'phraseText': phrase_text,
            }
