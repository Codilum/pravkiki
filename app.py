# Python библиотеки
import os
from decimal import Decimal
from time import sleep
from functools import wraps
from threading import Thread
from datetime import datetime, timedelta

# Мои модули
from logger import get_logger
from auth import auth, login_required
from positionAnalyze import SearchEngine
from config import Config
from models import db, Site, Phrase, Report, View, User, Analyze, Budget, Transaction
from telegram_auth import poll_updates


# Сторонние библиотеки
import schedule
from flask_cors import CORS
from sqlalchemy import text
from werkzeug.security import generate_password_hash
from flask import Flask, jsonify, render_template, request, session, redirect, url_for

#API_KEY=https://xmlstock.com/yandex/xml/?user=11794&key=fa2f040ef59b56f4a93125f156441c68
# Инициализация Flask приложения и конфигурация
app = Flask(__name__)
app.config.from_object(Config)
CORS(app)  # Включаем CORS для всего приложения

# Настройка логирования
siteLogger = get_logger('site')

# Регистрация Blueprint
app.register_blueprint(auth, url_prefix='/auth')

# Подклбчаем БД
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///instance/database.db'
#app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:////Users/mikitaludchik/Рабочие проекты/Версия 08_01_26/instance/database.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db.init_app(app)

# Создание таблиц в базе данных
with app.app_context():
    db.create_all()
    result = db.session.execute(
        text("PRAGMA table_info(user)")
    ).mappings().all()
    existing_columns = {row["name"] for row in result}
    if "telegram_username" not in existing_columns:
        db.session.execute(
            text("ALTER TABLE user ADD COLUMN telegram_username VARCHAR(100)")
        )
        db.session.commit()

# Получаем данные из .txt
API_KEY = None

# Функция для записи токена в файл
def save_api_key(new_key):
    global yaSearch
    yaSearch = SearchEngine(
            api_key_url=new_key,
            max_results=100
        )
    with open('api_key.txt', 'w') as file:
        file.write(new_key)

# Функция для чтения токена из файла
def load_api_key():
    global yaSearch
    if os.path.exists('api_key.txt'):
        with open('api_key.txt', 'r') as file:
            token = file.read().strip()
            print(token)
            yaSearch = SearchEngine(
                api_key_url = token,
                max_results=100
            )
            return token
    return None

yaSearch = None
API_KEY = load_api_key()

# TODO: Убрать тестовые запросы
@app.route('/addUserTest')
def addUserTest() -> str:
    User.add_user(
        username='admintest1',
        password='123',
        userStatus='admin'
    )
    user = User.get_user_by_username('admintest1')
    return jsonify({'message': f'<a href="/">{user.username}</a>'}), 200

# TODO: Убрать тестовые запросы

def check_role(roles):  # Проверка роли пользователя
    def wrapper(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            role = session.get('role')
            if role not in roles:
                return render_template('error.html', title='Ошибка...')
            return f(*args, **kwargs)
        return decorated_function
    return wrapper


@app.route('/checkB/<int:user_id>', methods=['GET'])
def charge_user_for_phrases(user_id):
    user = User.query.get(user_id)
    if not user:
        return '<a href="/">User not found</a>'

    total_deduction = 0.0

    # Получаем сайты пользователя
    for site in user.sites:
        # Получаем бюджет по сайту
        budgets = Budget.get_budget_by_site_id(site.id)
        if not budgets:
            continue

        for budget in budgets:
                phrases = Phrase.query.filter_by(site_id=site.id).all()

                for phrase in phrases:
                    total_deduction += budget.amountPerP
                    cost_per_phrase = Decimal(budget.amountPerP)  # Преобразуем в Decimal

                    # Создаем транзакцию
                    Transaction.add_transaction(phrase.id, cost_per_phrase)

                    # Обновляем баланс пользователя
                    if user.balance >= cost_per_phrase:
                        user.balance -= cost_per_phrase  # Преобразуем в Decimal
                    else:
                        return(f"Недостаточно средств на балансе пользователя {user.username}")


    db.session.commit()
    return f'Total deducted: <a href="/">{total_deduction}</a>'


def get_chargeable_users_for_site(site):
    return [user for user in site.users if user.userStatus == 'user']


def get_site_budget(site):
    return Budget.query.filter_by(siteID=site.id).first()


def get_daily_charge_per_phrase(site, budget):
    if not budget or budget.stockAmount is None or budget.stockAmount <= 0:
        return Decimal("0")
    phrases_count = len(site.phrases)
    if phrases_count == 0:
        return Decimal("0")
    daily_total = Decimal(str(budget.stockAmount))
    return (daily_total / Decimal(phrases_count)).quantize(Decimal("0.01"))


def ensure_users_can_pay(users, amount):
    if amount <= 0:
        return True, None
    for user in users:
        if user.balance is None:
            user.balance = Decimal("0")
        if Decimal(user.balance) < amount:
            return False, user
    return True, None


def charge_users(users, amount):
    if amount <= 0:
        return
    for user in users:
        if user.balance is None:
            user.balance = Decimal("0")
        user.balance = Decimal(user.balance) - amount


def create_phrase_transactions(phrase, amount, repeats=1):
    if amount <= 0:
        return
    for _ in range(repeats):
        db.session.add(Transaction(phraseID=phrase.id, amount=amount))


def can_start_site(site):
    budget = get_site_budget(site)
    if not budget:
        return True, None
    chargeable_users = get_chargeable_users_for_site(site)
    if not chargeable_users:
        return True, None
    daily_total = Decimal(str(budget.stockAmount or 0))
    per_click = Decimal(str(budget.amountPerP or 0))
    required_amount = max(daily_total, per_click)
    if required_amount <= 0:
        return True, None
    return ensure_users_can_pay(chargeable_users, required_amount)

@app.route('/api/get-token', methods=['GET'])
def get_token():
    """Возвращает текущий токен."""
    return jsonify({"token": API_KEY})


@app.route('/api/set-token', methods=['POST'])
def set_token():
    """Обновляет токен и сохраняет его в .env."""
    global API_KEY
    data = request.get_json()
    if not data or "token" not in data:
        return jsonify({"error": "Некорректные данные"}), 400

    API_KEY = data["token"]  # Обновляем токен в памяти
    save_api_key(API_KEY)    # Сохраняем токен в .env
    return jsonify({"message": "Токен успешно обновлен"})

analyzePhrases = [
        "Купить", "Куплю", "Покупка", "Скупка", "Продажа", "Продать", "Продам",
        "Заказать", "Заказ", "Приобрести", "Оплатить", "Оплата", "Аренда", "Арендовать",
        "Доставка", "Доставить", "Прокат", "В кредит", "Бронирование", "Оформить",
        "Нанять", "Услуги"
    ]

@app.route('/api/get-analyze-phrases', methods=['GET'])
def get_analyze_phrases():
    """Получить список фраз из базы данных."""
    return jsonify({"phrases": [phrase for phrase in analyzePhrases]})

@app.route('/api/add-alanyze-phrase/<int:site_id>', methods=['POST'])
def add_analyze_phrases(site_id):
    """Добавить новую фразу в базу данных."""

    role = session.get('role')
    username = session.get('username')
    if not username:
        return jsonify({'message': 'Пользователь не авторизован'}), 401
    data = request.get_json()
    phrase_status = 'пуск'
    dailyViews = 10
    totalViews = 100
    ctr = 10
    if not data or "phrase" not in data:
        return jsonify({"error": "Некорректные данные"}), 400

    new_phrase_text = data["phrase"].strip()
    if not new_phrase_text:
        return jsonify({"error": "Фраза не может быть пустой"}), 400

    for i in analyzePhrases:
        new_phrase = Phrase(
            phraseText=f"{i} {new_phrase_text}",
            site_id=site_id,
            status=phrase_status,
            creator=username,
            ordered=totalViews,
            daily=dailyViews,
            ctr=ctr
        )
        db.session.add(new_phrase)
        db.session.flush()
        new_view = View(phrase_id=new_phrase.id,
                        views_before=0, views_after=0)
        db.session.add(new_view)
        db.session.commit()

    return jsonify({"message": "Фраза успешно добавлена"})


# Работа с страницами
@app.route('/', methods=['GET'])
@login_required
@check_role(['admin', 'user', 'manager'])
def index() -> str:
    """
    Роут для главной страницы.
    Отображает шаблон index.html.
    """
    try:
        role = session.get('role')
        username = session.get('username')
        siteLogger.info(f"Рендер index.html  для пользователя - {username}")
        return render_template('index.html', username=username, title=f"{username} - Главная", role=role)
    except Exception as e:
        session.clear()
        siteLogger.info(
            f"Ошибка входа в index.html для пользователя - {username} - {e}")
        return redirect(url_for('auth.login'))

@app.route('/userDashboard', methods=['GET'])
@login_required
@check_role(['admin', 'manager'])
def user_dashboard() -> str:
    """
    Роут для страницы управления пользователями.
    Отображает шаблон userDashboard.html.
    """
    username = session.get('username')
    role = session.get('role')
    siteLogger.info(f"Рендер userDashboard.html для пользователя - {username}")
    return render_template('userDashboard.html', title=f"Dashboard - {username}", role=role, username=username)

@app.route('/phrases/<int:site_id>', methods=['GET'])
def phrases(site_id) -> str:
    """
    Роут для страницы с фразами конкретного сайта.
    Отображает шаблон phrases.html.
    """
    role = session.get('role')
    username = session.get('username')
    site = Site.query.get_or_404(site_id)
    phrases = Phrase.query.filter_by(site_id=site_id).all()
    siteLogger.info(
        f"Рендер phrases.html по сайту - {site_id} для пользователя - {username}")
    return render_template('phrases.html', title=f'{site.siteName} - Фразы', phrases=phrases, site_id=site_id, site_name=site.siteName, site_region=site.region, site_service=site.service, role=role, username=username)

@app.route('/phraseDetails/<int:phrase_id>', methods=['GET'])
def phrase_details(phrase_id) -> str:
    """
    Роут для страницы с детализацией по фразе.
    Отображает шаблон reportIndex.html.
    """
    username = session.get('username')
    phrase = Phrase.get_phrase_by_id(phrase_id=phrase_id)
    site = Site.get_site_by_id(site_id=phrase.site_id)
    siteLogger.info(
        f"Рендер phraseDetail.html по фразе {phrase.id} - для пользователя - {username}")
    role = session.get('role')
    return render_template('phraseDetail.html', title=phrase.phraseText, phrase=phrase, site_name=site.siteName, phrase_text=phrase.phraseText, phrase_id=phrase.id, site_id=site.id, role=role, username=username)

@app.route('/report', methods=['GET'])
def report() -> str:
    """
    Роут для страницы с отчетами.
    Отображает шаблон reportIndex.html.
    """
    role = session.get('role')
    username = session.get('username')
    siteLogger.info(f"Рендер reportIndex.html для пользователя - {username}")
    return render_template('reportIndex.html', title=f'{username} - Отчеты', role=role, username=username)

@app.route('/report/<int:report_id>', methods=['GET'])
def report_detail(report_id):
    """
    Роут для страницы с отчетами.
    Отображает шаблон reportDetail.html.
    """
    report = Report.query.get(report_id)
    username = session.get('username')
    if report:
        role = session.get('role')
        siteLogger.info(f"Рендер reportDetail.html - {report_id} для пользователя - {username}")
        return render_template('reportDetail.html', title=report.reportName, report=report, role=role, username=username)
    return render_template('error.html', message='Отчет не найден'), 404

@app.route('/phrasesAnalyze/', methods=['GET'])
def phrases_analyze() -> str:
    """
    Роут для страницы с детализацией по фразе.
    Отображает шаблон phraseAnalyze.html.
    """
    role = session.get('role')
    username = session.get('username')
    siteLogger.info(
        f"Рендер phraseAnalyze.html по сайту для пользователя - {username}")
    return render_template('phraseAnalyze.html', title=f'{username} - Анализ фраз', role=role, username=username)

@app.route('/addPoss/<int:phrase_id>/<int:poss>/<string:date>', methods=['GET'])
def add_position(phrase_id, poss, date):
    """
    Маршрут для добавления позиции к фразе.
    Если дата указана как 'none', используется текущая дата с текущими часами, минутами и секундами.
    """
    try:
        phrase = Phrase.query.get_or_404(phrase_id)
        last_analysis = Analyze.query.filter_by(phrase_id=phrase.id).order_by(
            Analyze.dateOfCreation.desc()).first()

        position_before = last_analysis.position_after if last_analysis else 101

        # Use the provided date or the current date if 'none' is provided
        if date.lower() == 'no':
            position_date = datetime.now()
        else:
            provided_date = datetime.strptime(date, '%Y-%m-%d')
            current_time = datetime.now().time()
            # Combine provided date with current time
            position_date = datetime.combine(provided_date, current_time)

        new_analyze = Analyze(
            phrase_id=phrase_id,
            dateOfCreation=position_date,
            position_before=position_before,
            position_after=poss
        )
        db.session.add(new_analyze)
        db.session.commit()

        return jsonify({'message': 'Position has been added'}), 200

    except MemoryError as e:
        return jsonify({'message': f'Error while position adding: {str(e)}'}), 500


@app.route('/deletePoss/<int:phrase_id>/<int:poss_id>', methods=['GET'])
def delete_position(phrase_id, poss_id):
    """
    Маршрут для удаления позиции по id.
    """
    try:
        analyze = Analyze.query.get_or_404(poss_id)

        # Проверяем, принадлежит ли позиция к данной фразе
        if analyze.phrase_id != phrase_id:
            return jsonify({'message': 'The position does not belong to the specified phrase.'}), 400

        db.session.delete(analyze)
        db.session.commit()
        return jsonify({'message': 'Position has been deleted'}), 200

    except Exception as e:
        return jsonify({'message': f'Error while position deleting: {str(e)}'}), 500

@app.route('/deletePositionsByDate/<int:phrase_id>/<string:date>', methods=['GET'])
def delete_positions_by_date(phrase_id, date):
    """
    Удаляет все позиции для данной фразы на указанную дату.
    """
    try:
        # Преобразуем строку даты в объект datetime
        position_date = datetime.strptime(date, '%Y-%m-%d').date()

        # Вызов метода для удаления позиций
        Analyze.delete_positions_by_phrase_and_date(phrase_id, position_date)

        return jsonify({'message': 'Positions have been deleted'}), 200

    except ValueError:
        return jsonify({'message': 'Invalid date format. Use YYYY-MM-DD'}), 400
    except Exception as e:
        return jsonify({'message': f'Error while deleting positions: {str(e)}'}), 500

# Работа с данными БД
@app.route('/get_sites', methods=['GET'])
def get_sites():
    sites = Site.get_all_sites()
    sites_data = [{'id': site.id, 'siteName': site.siteName,
                'service': site.service, 'region': site.region} for site in sites]
    return jsonify({'sites': sites_data})

@app.route('/get_sites/<string:role>/<string:username>', methods=['GET'])
def get_user_sites(role, username):
    selected_user_id = request.args.get('user_id')
    if role == 'admin':
        if selected_user_id:
            user = User.query.get(selected_user_id)
            sites = user.sites if user else []
        else:
            sites = Site.query.all()
    elif role == 'user':
        user = User.get_user_by_username(username=username)
        sites = user.sites
    elif role == 'manager':
        manager = User.get_user_by_username(username=username)
        if selected_user_id:
            # Check if this user is a client of the manager
            client = next((c for c in manager.clients if str(c.id) == selected_user_id), None)
            sites = client.sites if client else []
        else:
            sites = manager.get_client_sites()
    else:
        return jsonify({'sites': []})

    sites_data = []
    for site in sites:
        phrases_count = len(site.phrases)  # Подсчёт количества фраз для сайта

        # Проверка наличия бюджета у сайта
        budget_entry = site.budgets[0] if site.budgets else None
        budget = 0
        if budget_entry != None:
            if budget_entry.stockAmount != 0:
                budget = f"{budget_entry.stockAmount}/день"
            else:
                budget = f"{budget_entry.amountPerP}/клик"

        sites_data.append({
            'id': site.id,
            'siteName': site.siteName,
            'service': site.service,
            'region': site.region,
            'phrasesCount': phrases_count,
            'budget': budget
        })
    return jsonify({'sites': sites_data})


@app.route('/update_budget/<int:site_id>', methods=['POST'])
def update_budget(site_id):
    data = request.get_json()
    total_budget = data.get('totalBudgetPerDay')  # Общее количество денег
    amount_per_p = data.get('totalBudgetPerClick')  # Стоимость за фразу
    username = session.get('username')
    user = User.get_user_by_username(username=username)
    site = Site.query.get(site_id)
    if not site:
        return jsonify({'error': 'Site not found'}), 404

    # Получаем существующий бюджет для сайта
    existing_budget = Budget.query.filter_by(siteID=site_id).first()
    phrase_count = len(site.phrases)  # Количество фраз на сайте

    # Если количество фраз на сайте равно 0, возвращаем ошибку
    if phrase_count == 0:
        return jsonify({'error': 'для данного сайта нет фраз'}), 400

    # Преобразуем строки в числа, если они не None
    try:
        if total_budget is not None:
            total_budget = float(total_budget)

        if amount_per_p is not None:
            amount_per_p = float(amount_per_p)
    except ValueError:
        return jsonify({'error': 'Invalid input: totalBudget and amountPerP should be numbers'}), 400

    # Если ни тот, ни другой параметр не введены, возвращаем ошибку
    if total_budget is None or amount_per_p is None:
        return jsonify({'error': 'Insufficient data to calculate budget'}), 400

    # Если бюджет уже существует, обновляем его
    if existing_budget:
        existing_budget.amountPerP = amount_per_p
        existing_budget.stockAmount = total_budget
        db.session.commit()
        return jsonify({'success': True, 'message': 'Budget updated'}), 200
    else:
        # Если бюджета нет, создаем новый
        new_budget = Budget(
            creatorID=user.id,
            siteID=site_id,
            amountPerP=amount_per_p,
            stockAmount=total_budget
        )
        db.session.add(new_budget)
        db.session.commit()
        return jsonify({'success': True, 'message': 'Budget created'}), 201

@app.route('/get_user_balance')
def get_user_balance():
    username = session.get('username')
    role = session.get('role')
    user = User.get_user_by_username(username)
    if user:
        if role == 'manager':
            total_balance = sum(
                Decimal(client.balance or 0) for client in user.clients
            )
            return jsonify({'balance': float(total_balance)})
        return jsonify({'balance': float(user.balance) if user.balance is not None else 0})
    else:
        return jsonify({'error': 'User not found'}), 404

@app.route('/add_site', methods=['POST'])
def add_site():
    data = request.get_json()
    site_name = data.get('siteName')
    service = data.get('service')
    region = data.get('region')
    if site_name and service and region:
        Site.add_site(site_name, service, region)
        return jsonify({'message': 'Сайт добавлен'}), 200
    return jsonify({'message': 'Ошибка при добавлении сайта'}), 400

@app.route('/delete_site/<int:site_id>', methods=['DELETE'])
def delete_site(site_id):
    site = Site.query.get(site_id)
    if site:
        Site.delete_site_by_id(site_id)
        return jsonify({'message': 'Сайт удален'}), 200
    return jsonify({'message': 'Ошибка при удалении сайта'}), 400

@app.route('/edit_site/<int:site_id>', methods=['PUT'])
def edit_site(site_id):
    data = request.get_json()
    site_name = data.get('siteName')
    service = data.get('service')
    region = data.get('region')
    site = Site.query.get(site_id)
    if site and site_name and service and region:
        site.siteName = site_name
        site.service = service
        site.region = region
        db.session.commit()
        return jsonify({'message': 'Данные сайта изменены'}), 200
    return jsonify({'message': 'Ошибка при изменении данных сайта'}), 400

@app.route('/get_phrases/<int:site_id>', methods=['GET'])
def get_phrases(site_id):
    sort_by = request.args.get('sort', 'default')
    add_analyze = request.args.get('add_analyze', 'false').lower() == 'true'  # Проверяем, был ли запрос на добавление анализа
    phrases = Phrase.get_phrases_by_site_id(site_id=site_id)
    phrase_list = []
    site = Site.get_site_by_id(site_id=site_id)

    phrase_ids = [phrase.id for phrase in phrases]
    last_views = {}
    last_analyzes = {}
    if phrase_ids:
        view_subquery = db.session.query(
            View.phrase_id,
            db.func.max(View.dateOfCreation).label("max_date")
        ).filter(View.phrase_id.in_(phrase_ids)).group_by(View.phrase_id).subquery()
        latest_views = db.session.query(View).join(
            view_subquery,
            (View.phrase_id == view_subquery.c.phrase_id)
            & (View.dateOfCreation == view_subquery.c.max_date)
        ).all()
        last_views = {view.phrase_id: view for view in latest_views}

        analyze_subquery = db.session.query(
            Analyze.phrase_id,
            db.func.max(Analyze.dateOfCreation).label("max_date")
        ).filter(Analyze.phrase_id.in_(phrase_ids)).group_by(Analyze.phrase_id).subquery()
        latest_analyzes = db.session.query(Analyze).join(
            analyze_subquery,
            (Analyze.phrase_id == analyze_subquery.c.phrase_id)
            & (Analyze.dateOfCreation == analyze_subquery.c.max_date)
        ).all()
        last_analyzes = {analyze.phrase_id: analyze for analyze in latest_analyzes}

    for phrase in phrases:
        last_view = last_views.get(phrase.id)
        last_analyze = last_analyzes.get(phrase.id)
        formatted_date = last_view.dateOfCreation.strftime('%d-%m-%Y %H:%M') if last_view else None

        # Если пришел запрос на добавление нового анализа
        if add_analyze and last_analyze:
            # Пример добавления нового анализа с небольшим изменением позиции
            new_position_after = last_analyze.position_after + 1  # Добавляем 1 к текущей позиции
            Analyze.add_analysis(phrase.id, last_analyze.position_after, new_position_after)

        # Обновляем информацию о последнем анализе после возможного добавления нового
        last_analyze = Analyze.get_analyze_by_phrase_id(phrase.id)[-1] if phrase.analyze else last_analyze

        phrase_list.append({
            "id": phrase.id,
            "phraseText": phrase.phraseText,
            "views": last_view.views_after if last_view else None,
            "status": phrase.status,
            "siteName": site.siteName,
            "last_view_date": last_view.dateOfCreation if last_view else None,
            "editDate": formatted_date,
            "ordered": phrase.ordered,
            "daily": phrase.daily,
            "ctr": phrase.ctr,
            "last_analyze_position": last_analyze.position_after if last_analyze else None  # Новый анализ
        })

    if sort_by == 'alphabetical':
        sorted_phrases = sorted(
            phrase_list, key=lambda x: x["phraseText"].lower())
    elif sort_by == 'position-asc':
        sorted_phrases = sorted(
            phrase_list,
            key=lambda x: (x["last_analyze_position"] is None, x["last_analyze_position"]),
        )
    elif sort_by == 'position-desc':
        sorted_phrases = sorted(
            phrase_list,
            key=lambda x: (
                x["last_analyze_position"] is None,
                -(x["last_analyze_position"] or 0),
            ),
        )
    else:
        sorted_phrases = sorted(
            phrase_list, key=lambda x: x["last_view_date"], reverse=False)

    return jsonify({"phrases": sorted_phrases})

@app.route('/get_all_phrases', methods=['GET'])
def get_all_phrases():
    phrases = Phrase.query.all()
    phrases_data = []
    for phrase in phrases:
        last_view = View.query.filter_by(phrase_id=phrase.id).order_by(
            View.dateOfCreation.desc()).first()
        views = last_view.views_after if last_view else 0
        phrases_data.append({'id': phrase.id, 'siteName': phrase.site.siteName,
                             'phraseText': phrase.phraseText, 'views': views})
    return jsonify({'phrases': phrases_data})

@app.route('/add_phrase/<int:site_id>', methods=['POST'])
def add_phrase(site_id):
    role = session.get('role')
    username = session.get('username')
    if not username:
        return jsonify({'message': 'Пользователь не авторизован'}), 401
    data = request.get_json()
    phrase_text = data.get('phraseText')
    phrase_status = data.get('status', 'Пуск')
    dailyViews = data.get('dailyViews')
    totalViews = data.get('totalViews')
    ctr = data.get('ctr')
    if phrase_text:
        if phrase_status.lower() == 'пуск':
            site = Site.get_site_by_id(site_id=site_id)
            can_start, blocked_user = can_start_site(site)
            if not can_start:
                return jsonify({
                    'message': f'Недостаточно средств на балансе пользователя {blocked_user.username}'
                }), 400
        if ',' in phrase_text:
            for segment in phrase_text.split(','):
                segment = segment.strip()
                if segment:
                    new_phrase = Phrase(
                        phraseText=segment,
                        site_id=site_id,
                        status=phrase_status,
                        creator=username,
                        ordered=totalViews,
                        daily=dailyViews,
                        ctr=ctr
                    )
                    db.session.add(new_phrase)
                    db.session.flush()
                    new_view = View(phrase_id=new_phrase.id,
                                    views_before=0, views_after=0)
                    db.session.add(new_view)
                    db.session.commit()
        else:
            new_phrase = Phrase(
                phraseText=phrase_text,
                site_id=site_id,
                status=phrase_status,
                creator=username,
                ordered=totalViews,
                daily=dailyViews,
                ctr=ctr
            )
            db.session.add(new_phrase)
            db.session.flush()
            new_view = View(phrase_id=new_phrase.id,
                            views_before=0, views_after=0)
            db.session.add(new_view)
            db.session.commit()
        return jsonify({'message': 'Фразы добавлены'}), 200
    return jsonify({'message': 'Ошибка при добавлении фразы'}), 400

@app.route('/edit_phrase/<int:phrase_id>', methods=['PUT'])
def edit_phrase(phrase_id):
    data = request.get_json()
    try:
        phrase_text = data.get('phraseText')
        phrase_status = data.get('status')
        totalViews = int(data.get('totalViews'))
        dailyViews = int(data.get('dailyViews'))
        ctr = int(data.get('ctr'))
        views = int(data.get('views'))
    except TypeError:
        return jsonify({'message': 'Данные заполнены неправильно'}), 400
    phrase = Phrase.query.get_or_404(phrase_id)
    if phrase_status and phrase_status.lower() == 'пуск':
        site = Site.get_site_by_id(site_id=phrase.site_id)
        can_start, blocked_user = can_start_site(site)
        if not can_start:
            return jsonify({
                'message': f'Недостаточно средств на балансе пользователя {blocked_user.username}'
            }), 400
    if phrase and phrase_text and views is not None:
        phrase.phraseText = phrase_text
        phrase.status = phrase_status
        phrase.daily = dailyViews
        phrase.ordered = totalViews
        phrase.ctr = ctr
        db.session.commit()
        last_view = View.query.filter_by(
            phrase_id=phrase.id).order_by(View.id.desc()).first()
        views_before = last_view.views_after if last_view else 0
        new_view = View(phrase_id=phrase.id,
                        views_before=views_before, views_after=views)
        db.session.add(new_view)
        db.session.commit()
        return jsonify({'message': 'Фраза изменена'}), 200
    return jsonify({'message': 'Ошибка при изменении фразы'}), 400

@app.route('/delete_phrase/<int:phrase_id>', methods=['DELETE'])
def delete_phrase(phrase_id):
    phrase = Phrase.query.get_or_404(phrase_id)
    if phrase:
        Phrase.delete_phrase(phrase_id=phrase_id)
        return jsonify({'message': 'Фраза удалена'}), 200
    return jsonify({'message': 'Ошибка при удалении фразы'}), 400

@app.route('/decrement_views/<int:phrase_id>', methods=['POST'])
def decrement_views(phrase_id):
    phrase = Phrase.query.get_or_404(phrase_id)
    if phrase:
        last_view = View.query.filter_by(phrase_id=phrase.id).order_by(
            View.dateOfCreation.desc()).first()
        if last_view:
            views_after = last_view.views_after - 1
        else:
            views_after = 0
        new_view = View(phrase_id=phrase.id,
                        views_before=last_view.views_after if last_view else 0, views_after=views_after)
        db.session.add(new_view)
        db.session.commit()
        return jsonify({'message': 'Просмотры уменьшены'}), 200
    return jsonify({'message': 'Ошибка при уменьшении просмотров'}), 400

@app.route('/increment_views/<int:phrase_id>', methods=['POST'])
def increment_views(phrase_id):
    phrase = Phrase.query.get_or_404(phrase_id)
    if phrase:
        site = Site.get_site_by_id(site_id=phrase.site_id)
        budget = get_site_budget(site)
        per_click_amount = Decimal(str(budget.amountPerP)) if budget else Decimal("0")
        chargeable_users = get_chargeable_users_for_site(site)

        if phrase.status.lower() == 'пуск' and per_click_amount > 0:
            can_pay, blocked_user = ensure_users_can_pay(chargeable_users, per_click_amount)
            if not can_pay:
                return jsonify({
                    'message': f'Недостаточно средств на балансе пользователя {blocked_user.username}'
                }), 400
            if chargeable_users:
                charge_users(chargeable_users, per_click_amount)
                repeats = len(chargeable_users)
            else:
                repeats = 1
            create_phrase_transactions(phrase, per_click_amount, repeats=repeats)

        last_view = View.query.filter_by(phrase_id=phrase.id).order_by(
            View.dateOfCreation.desc()).first()
        views_after = last_view.views_after + 1 if last_view else 1
        new_view = View(phrase_id=phrase.id,
                        views_before=last_view.views_after if last_view else 0, views_after=views_after)
        db.session.add(new_view)
        db.session.commit()
        return jsonify({'message': 'Просмотры увеличены'}), 200
    return jsonify({'message': 'Ошибка при увеличении просмотров'}), 400


@app.route('/get_position_data/<int:phrase_id>', methods=['GET'])
def get_position_data(phrase_id):
    interval = request.args.get('interval', 'day')
    now = datetime.now()

    if interval == 'month':
        start_date = now - timedelta(days=30)
    elif interval == 'year':
        start_date = now - timedelta(days=365)
    elif interval == 'all_time':
        start_date = datetime.min
    else:
        return jsonify({"error": "Invalid interval"}), 400

    analyzes = Analyze.query.filter(
        Analyze.phrase_id == phrase_id,
        Analyze.dateOfCreation >= start_date
    ).order_by(Analyze.dateOfCreation.desc()).all()
    ids = [analyze.id for analyze in analyzes]  # Получаем id анализов
    dates = [analyze.dateOfCreation.strftime(
        '%d.%m.%Y') for analyze in analyzes]
    positions_after = [analyze.position_after for analyze in analyzes]

    return jsonify({
        "dates": dates,
        "id": ids,
        "positions_after": positions_after
    })

@app.route('/get_all_views/<int:phrase_id>', methods=['GET'])
def get_all_views(phrase_id):
    phrase = Phrase.get_phrase_by_id(phrase_id=phrase_id)
    views = View.get_views_by_phrase_id(phrase_id=phrase_id)
    views_data = []
    for view in views:
        if view.views_before == 0 and view.views_after == 0:
            continue
        if view.views_before == view.views_after:
            continue
        formatted_date = view.dateOfCreation.strftime('%d-%m-%Y %H:%M')
        views_data.append({
            'dateOfCreation': formatted_date,
            'views_before': view.views_before,
            'views_after': view.views_after,
            'difference': view.difference
        })
    return jsonify({'views': views_data, 'phraseStatus': phrase.status})

@app.route('/toggle_phrase_status/<int:phrase_id>', methods=['PUT'])
def toggle_phrase_status(phrase_id):
    phrase = Phrase.get_phrase_by_id(phrase_id=phrase_id)
    new_status = "пуск" if phrase.status == "стоп" else "стоп"
    if new_status == "пуск":
        site = Site.get_site_by_id(site_id=phrase.site_id)
        can_start, blocked_user = can_start_site(site)
        if not can_start:
            return jsonify({
                "error": f"Недостаточно средств на балансе пользователя {blocked_user.username}"
            }), 400
    phrase.status = new_status
    db.session.commit()
    return jsonify({"newPhraseStatus": new_status})


@app.route('/phrase_position/<int:phrase_id>', methods=['GET'])
def phrase_position(phrase_id):
    phrase = Phrase.get_phrase_by_id(phrase_id=phrase_id)
    if not phrase:
        return jsonify({'message': 'Фраза не найдена'}), 404
    site = Site.get_site_by_id(site_id=phrase.site_id)
    if not site:
        return jsonify({'message': 'Сайт не найден'}), 404
    position = yaSearch.get_phrase_position(
        phrase=phrase,
        site=site,
    )
    if position is None:
        return jsonify({'message': 'Не удалось найти позицию'}), 500
    if position['position'] is None:
        return jsonify({'message': 'Домен не находится в топ 100'}), 200
    else:
        return jsonify({'message': f"Позиция домена в запросе: {position['position']}"}), 200


@app.route('/get_budget_details/<int:phrase_id>', methods=['GET'])
def get_budget_details(phrase_id):
    interval = request.args.get('interval')
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')

    query = Transaction.query.filter_by(phraseID=phrase_id)

    if interval:
        if interval == 'day':
            query = query.filter(Transaction.dateOfCreation >= datetime.utcnow() - timedelta(days=1))
        elif interval == 'week':
            query = query.filter(Transaction.dateOfCreation >= datetime.utcnow() - timedelta(weeks=1))
        elif interval == 'two_weeks':
            query = query.filter(Transaction.dateOfCreation >= datetime.utcnow() - timedelta(weeks=2))
        elif interval == 'month':
            query = query.filter(Transaction.dateOfCreation >= datetime.utcnow() - timedelta(weeks=4))

    if start_date and end_date:
        try:
            start_date_parsed = datetime.strptime(start_date, '%Y-%m-%d')
            end_date_parsed = datetime.strptime(end_date, '%Y-%m-%d') + timedelta(days=1)
            query = query.filter(Transaction.dateOfCreation >= start_date_parsed, Transaction.dateOfCreation < end_date_parsed)
        except ValueError:
            return jsonify({"error": "Invalid date format"}), 400

    budget_details = query.all()
    return jsonify([item.to_dict() for item in budget_details])


@app.route('/express_analysis/<int:site_id>/<string:phrase_text>', methods=['GET'])
def express_analysis(site_id, phrase_text):
    site = Site.get_site_by_id(site_id=site_id)
    if not site:
        return jsonify({'message': 'Сайт не найден'}), 404
    position = yaSearch.express_analysis(
        site=site,
        phrase_text=phrase_text,
    )
    if position is None:
        return jsonify({'message': 'Не удалось найти позицию'}), 500
    if position['position'] is None:
        return jsonify({'message': 'Домен не находится в топ 100'}), 200
    else:
        return jsonify({'message': f"Позиция домена в запросе: {position['position']}"}), 200

@app.route('/get_users', methods=['GET'])
def admin_get_users():
    role = session.get('role')
    username = session.get('username')
    if role == 'manager':
        manager = User.get_user_by_username(username)
        users = [client.to_dict() for client in manager.clients] if manager else []
    else:
        users = User.get_all_users()
    return jsonify({"users": users})

@app.route('/add_user', methods=['POST'])
def add_user():
    data = request.get_json()
    username = data['username']
    password = data['password']
    sites = data['sites']
    userStatus = data.get('userStatus', 'user')
    linkedUsers = data.get('linkedUsers', [])
    balance  = data.get('balance', 0)

    # Создание нового пользователя
    new_user = User(
        username=username,
        userpassword=generate_password_hash(password),
        userStatus=userStatus,
        balance=balance,
    )

    db.session.add(new_user)
    db.session.commit()

    # Добавление сайтов пользователю
    for site_id in sites:
        site = Site.query.get(site_id)
        if site:
            new_user.sites.append(site)

    # Преобразование идентификаторов пользователей в объекты User и добавление их в new_user.clients
    if linkedUsers:
        linked_users = User.query.filter(User.id.in_(linkedUsers)).all()
        new_user.clients.extend(linked_users)

    db.session.commit()
    return jsonify({'message': 'Пользователь успешно добавлен'}), 201

@app.route('/edit_user/<int:user_id>', methods=['PUT'])
def edit_user(user_id):
    data = request.get_json()
    user = User.query.get(user_id)

    if not user:
        return jsonify({'message': 'Пользователь не найден'}), 404

    username = data.get('username', user.username)
    password = data.get('password', None)
    sites = data.get('sites', None)
    userStatus = data.get('userStatus', 'user')
    linkedUsers  = data.get('linkedUsers', [])
    balance  = data.get('balance', 0)

    user.userStatus = userStatus
    user.username = username
    user.balance  = balance

    user.clients = User.query.filter(User.id.in_(linkedUsers)).all()
    if password:
        user.userpassword = generate_password_hash(password)

    if sites is not None:
        user.sites = []
        for site_id in sites:
            site = Site.query.get(site_id)
            if site:
                user.sites.append(site)

    db.session.commit()
    return jsonify({'message': 'Пользователь успешно обновлен'})

@app.route('/delete_user/<int:user_id>', methods=['DELETE'])
def delete_user(user_id):
    user = User.query.get(user_id)
    if not user:
        return jsonify({'message': 'Не нашли данного пользователя'}), 404

    deleteStatus = User.delete_user(user_id=user_id)
    if deleteStatus == "Нельзя удалить единственного админа":
        return jsonify({'message': "Нельзя удалить единственного админа"}), 404
    return jsonify({'message': 'Пользователь успешно удален'})

@app.route('/restore_user/<int:user_id>', methods=['PUT'])
def restore_user(user_id):
    user = User.query.get(user_id)
    if user:
        if user.userStatus == 'deleted':
            user.userStatus = 'user'
            db.session.commit()
            return jsonify({'message': 'Пользователь восстановлен успено'}), 200
        else:
            return jsonify({'message': 'Пользователь не удален'}), 400
    return jsonify({'message': 'Пользователь не найден'}), 404

@app.route('/get_reports', methods=['GET'])
def get_reports():
    reports = Report.query.all()
    reports_data = [
        {
            'id': report.id,
            'dateOfCreation': report.dateOfCreation.strftime('%Y-%m-%d %H:%M:%S'),
            'reportName': report.reportName,
            'sites': [{'id': site.id, 'siteName': site.siteName} for site in report.sites]
        } for report in reports
    ]
    return jsonify({'reports': reports_data})

@app.route('/add_report', methods=['POST'])
def add_report():
    data = request.get_json()
    report_name = data.get('reportName')
    site_ids = data.get('siteIds')

    if report_name and site_ids:
        Report.add_report(report_name, site_ids, [])
        return jsonify({'message': 'Отчет добавлен'}), 200
    return jsonify({'message': 'Ошибка при добавлении отчета'}), 400

@app.route('/edit_report/<int:report_id>', methods=['PUT'])
def edit_report(report_id):
    data = request.get_json()
    report_name = data.get('reportName')
    site_ids = data.get('siteIds')

    report = Report.query.get(report_id)
    if report and report_name and site_ids:
        report.reportName = report_name
        report.sites = Site.query.filter(Site.id.in_(site_ids)).all()
        db.session.commit()
        return jsonify({'message': 'Отчет обновлен'}), 200
    return jsonify({'message': 'Ошибка при обновлении отчета'}), 400

@app.route('/delete_report/<int:report_id>', methods=['DELETE'])
def delete_report(report_id):
    report = Report.query.get(report_id)
    if report:
        db.session.delete(report)
        db.session.commit()
        return jsonify({'message': 'Отчет удален'}), 200
    return jsonify({'message': 'Ошибка при удалении отчета'}), 400

@app.route('/get_phrases_analyze/<int:days>', methods=['GET'])
def get_phrases_analyze(days):
    # Определяем временной интервал
    start_date = datetime.utcnow() - timedelta(days=days)

    # Получаем все фразы
    phrases = Phrase.query.all()
    phrases_data = []

    for phrase in phrases:
        # Получаем данные анализов за последние дни
        analyzes = Analyze.query.filter(
            Analyze.phrase_id == phrase.id,
            Analyze.dateOfCreation >= start_date
        ).order_by(Analyze.dateOfCreation).all()

        # Фильтруем позиции
        positions = [analyze.position_after for analyze in analyzes if analyze.position_after not in [0, 102]]

        # Если после фильтрации нет позиций, пропускаем эту фразу
        if not positions:
            continue

        # Получаем платформу (siteName) и фиксируем её как "Яндекс"
        platform = phrase.site.siteName if phrase.site else "Неизвестно"
        system = "Яндекс"

        phrases_data.append({
            'time': analyzes[-1].dateOfCreation.strftime('%Y-%m-%d %H:%M:%S'),
            'phrase': phrase.phraseText,
            'system': system,
            'platform': platform,
            'positions': positions
        })

    return jsonify({"phrases": phrases_data})

# Анализавтор фраз

@app.route('/phrase-analyzer', methods=['GET'])
@login_required
@check_role(['admin', 'user', 'manager'])
def phrase_analyzer():
    role = session.get('role')
    username = session.get('username')
    siteLogger.info(f"Анализатор фращ phraze_analyzer.html  для пользователя - {username}")
    return render_template('phraze_analyzer.html', username=username, title=f"{username} - Анализавтор фраз", role=role)

@app.route('/analyze-phrases', methods=['POST'])
@login_required
@check_role(['admin', 'user', 'manager'])
def analyze_phrases():
    try:
        # Получаем данные из формы
        domain = request.form.get('domain')
        region = request.form.get('region')
        limit = int(request.form.get('limit', 100))
        input_type = request.form.get('inputType')

        # Получаем фразы в зависимости от типа ввода
        if input_type == 'file':
            file = request.files.get('phrasesFile')
            if not file:
                return jsonify({'error': 'Файл не загружен'}), 400
            phrases = file.read().decode('utf-8').splitlines()
        else:
            text = request.form.get('phrasesText', '')
            phrases = [line.strip() for line in text.split('\n') if line.strip()]

        if not phrases:
            return jsonify({'error': 'Не указаны фразы для анализа'}), 400

        # Создаем временный объект сайта для анализа
        class TempSite:
            def __init__(self, siteName, region):
                self.siteName = siteName
                self.region = region
                self.service = 'yandex'

        temp_site = TempSite(domain, region)

        # Анализируем каждую фразу
        results = []
        for phrase_text in phrases[:limit]:  # Ограничиваем количество фраз
            if not phrase_text.strip():
                continue

            position_data = yaSearch.express_analysis(
                site=temp_site,
                phrase_text=phrase_text
            )

            # Обрабатываем результат в зависимости от статуса
            if position_data.get('status') == 'success':
                results.append({
                    'phrase': phrase_text,
                    'position': position_data.get('position'),
                    'url': position_data.get('link'),
                    'status': 'success'
                })
            else:
                results.append({
                    'phrase': phrase_text,
                    'position': None,
                    'url': None,
                    'status': 'error',
                    'error': 'Не удалось получить данные'
                })
        #print(results)
        return jsonify({
            'success': True,
            'results': results,
            'domain': domain,
            'region': region,
            'total_phrases': len(phrases),
            'analyzed_phrases': len(results)
        })

    except Exception as e:
        siteLogger.error(f"Ошибка при анализе фраз: {str(e)}")
        return jsonify({
            'success': False,
            'error': f'Ошибка при анализе фраз: {str(e)}',
            'domain': domain,
            'region': region
        }), 500

@app.route('/add-phrases-to-project', methods=['POST'])
@login_required
@check_role(['admin', 'user', 'manager'])
def add_phrases_to_project():
    try:
        # Получаем данные из запроса
        data = request.get_json()
        site_id = data.get('siteId')
        phrases = data.get('phrases', [])
        username = session.get('username')

        if not site_id or not phrases:
            return jsonify({'success': False, 'error': 'Не указан siteId или фразы'}), 400

        # Проверяем, существует ли сайт
        site = Site.query.get(site_id)
        if not site:
            return jsonify({'success': False, 'error': 'Сайт не найден'}), 404

        # Значения по умолчанию для новых фраз
        phrase_status = data.get('status', 'пуск')
        dailyViews = 100
        totalViews = 1000
        ctr = 10

        # Добавляем каждую фразу в базу данных
        for phrase_data in phrases:
            phrase_text = phrase_data.get('phrase')
            if not phrase_text:
                continue  # Пропускаем пустые фразы

            # Проверяем, не существует ли уже такая фраза для данного сайта
            existing_phrase = Phrase.query.filter_by(phraseText=phrase_text, site_id=site_id).first()
            if existing_phrase:
                continue  # Пропускаем, если фраза уже существует

            # Создаем новую фразу
            new_phrase = Phrase(
                phraseText=phrase_text,
                site_id=site_id,
                status=phrase_status,
                creator=username,
                ordered=totalViews,
                daily=dailyViews,
                ctr=ctr
            )
            db.session.add(new_phrase)
            db.session.flush()  # Получаем ID новой фразы

            # Создаем запись в таблице View
            new_view = View(
                phrase_id=new_phrase.id,
                views_before=0,
                views_after=0
            )
            db.session.add(new_view)

        db.session.commit()
        return jsonify({'success': True, 'message': 'Фразы успешно добавлены в проект'}), 200

    except Exception as e:
        db.session.rollback()
        siteLogger.error(f"Ошибка при добавлении фраз в проект: {str(e)}")
        return jsonify({'success': False, 'error': f'Ошибка при добавлении фраз: {str(e)}'}), 500

@app.route('/get_all_phrases_with_details', methods=['GET'])
@login_required
@check_role(['admin', 'user', 'manager'])
def get_all_phrases_with_details():
    try:
        # Получаем параметры из запроса
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        username = session.get('username')
        role = session.get('role')

        # Определяем временной интервал
        if start_date and end_date:
            try:
                start_date = datetime.strptime(start_date, '%Y-%m-%d')
                end_date = datetime.strptime(end_date, '%Y-%m-%d') + timedelta(days=1)
            except ValueError:
                return jsonify({'success': False, 'error': 'Неверный формат даты. Используйте YYYY-MM-DD'}), 400
        else:
            # По умолчанию берем данные за последний месяц
            end_date = datetime.utcnow()
            start_date = end_date - timedelta(days=30)

        # Получаем сайты в зависимости от роли пользователя
        if role == 'admin':
            sites = Site.query.all()
        elif role == 'user':
            user = User.get_user_by_username(username)
            sites = user.sites
        elif role == 'manager':
            user = User.get_user_by_username(username)
            sites = user.get_client_sites()
        else:
            return jsonify({'success': False, 'error': 'Недостаточно прав'}), 403

        # Собираем данные о фразах
        phrases_data = []
        for site in sites:
            phrases = Phrase.query.filter_by(site_id=site.id).all()
            for phrase in phrases:
                # Получаем анализы и просмотры за указанный период
                analyzes = Analyze.query.filter(
                    Analyze.phrase_id == phrase.id,
                    Analyze.dateOfCreation >= start_date,
                    Analyze.dateOfCreation < end_date
                ).order_by(Analyze.dateOfCreation).all()

                views = View.query.filter(
                    View.phrase_id == phrase.id,
                    View.dateOfCreation >= start_date,
                    View.dateOfCreation < end_date
                ).order_by(View.dateOfCreation).all()

                # Формируем данные анализов
                analyze_data = [
                    {
                        'date': analyze.dateOfCreation.strftime('%Y-%m-%d %H:%M:%S'),
                        'position_before': analyze.position_before,
                        'position_after': analyze.position_after
                    } for analyze in analyzes
                ]

                # Формируем данные просмотров
                view_data = [
                    {
                        'date': view.dateOfCreation.strftime('%Y-%m-%d %H:%M:%S'),
                        'views_before': view.views_before,
                        'views_after': view.views_after,
                        'difference': view.difference
                    } for view in views if view.views_before != view.views_after
                ]

                # Добавляем данные фразы
                phrases_data.append({
                    'phrase_id': phrase.id,
                    'phrase_text': phrase.phraseText,
                    'site_id': site.id,
                    'site_name': site.siteName,
                    'region': site.region,
                    'service': site.service,
                    'status': phrase.status,
                    'creator': phrase.creator,
                    'ordered': phrase.ordered,
                    'daily': phrase.daily,
                    'ctr': phrase.ctr,
                    'analyzes': analyze_data,
                    'views': view_data
                })

        return jsonify({
            'success': True,
            'phrases': phrases_data,
            'total_phrases': len(phrases_data)
        }), 200

    except Exception as e:
        siteLogger.error(f"Ошибка при получении данных фраз: {str(e)}")
        return jsonify({
            'success': False,
            'error': f'Ошибка при получении данных фраз: {str(e)}'
        }), 500

# Функция обновления данных позиции
def update_positions_job(app):
    siteLogger.info("Начинаю обновление позиций")
    try:
        with app.app_context():  # Создаем контекст приложения вручную
            yaData = yaSearch.update_positions()
            siteLogger.info(f"{yaData['message']}")
    except Exception as ex:
        siteLogger.error(f"Ошибка при обновлении позиций - {ex}")


def daily_budget_charge_job(app):
    siteLogger.info("Начинаю ежедневное списание бюджета")
    try:
        with app.app_context():
            sites = Site.query.all()
            for site in sites:
                budget = get_site_budget(site)
                if not budget or not budget.stockAmount or budget.stockAmount <= 0:
                    continue
                phrases = site.phrases
                if not phrases:
                    continue
                daily_total = Decimal(str(budget.stockAmount))
                per_phrase_amount = get_daily_charge_per_phrase(site, budget)
                if per_phrase_amount <= 0:
                    continue
                chargeable_users = get_chargeable_users_for_site(site)
                if chargeable_users:
                    can_pay, blocked_user = ensure_users_can_pay(chargeable_users, daily_total)
                    if not can_pay:
                        siteLogger.info(
                            f"Недостаточно средств для ежедневного списания у пользователя {blocked_user.username} по сайту {site.siteName}"
                        )
                        continue
                    charge_users(chargeable_users, daily_total)
                    repeats = len(chargeable_users)
                else:
                    repeats = 1

                for phrase in phrases:
                    create_phrase_transactions(phrase, per_phrase_amount, repeats=repeats)
            db.session.commit()
    except Exception as ex:
        db.session.rollback()
        siteLogger.error(f"Ошибка при ежедневном списании бюджета - {ex}")

# Функция для запуска планировщика в отдельном потоке
def start_scheduler(app):
    schedule.every(10).minutes.do(update_positions_job, app=app)
    schedule.every().day.at("00:00").do(daily_budget_charge_job, app=app)
    while True:
        schedule.run_pending()
        sleep(1)

# Запуск проекта
if __name__ == '__main__':
    scheduler_thread = Thread(target=start_scheduler, args=(app,), daemon=True)
    scheduler_thread.start()
    telegram_token = app.config.get("TELEGRAM_BOT_TOKEN")
    if telegram_token:
        telegram_thread = Thread(
            target=poll_updates,
            args=(app, telegram_token),
            daemon=True
        )
        telegram_thread.start()
    app.run(debug=True, host='0.0.0.0', port=5002)
    #app.run(debug=True)
