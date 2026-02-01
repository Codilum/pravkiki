from datetime import datetime
from flask import Blueprint, render_template, redirect, url_for, request, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from functools import wraps


from models import db, Site, Phrase, Report, View, User, TelegramLoginCode


# Инициализация Blueprint
auth = Blueprint('auth', __name__)


# Декораторы
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('auth.login'))

        user_id = session['user_id']
        user = User.get_user_by_id(int(user_id))
        if user is None:
            session.clear()
            return redirect(url_for('auth.login'))
        return f(*args, **kwargs)
    return decorated_function

# Маршрутизаторы страниц


@auth.route('/login', methods=['GET', 'POST'])
def login():
    error = None
    if request.method == 'POST':
        username = request.form['username']
        password = request.form['password']
        user = User.get_user_by_username(username)
        if user is None:
            error = 'Пользователь не найден'
        elif user.userStatus == 'deleted':
            error = 'Данный пользователь заблокирован'
        elif not check_password_hash(user.userpassword, password):
            error = 'Неправильный пароль'
        else:
            session['user_id'] = user.id
            session['username'] = user.username
            session['role'] = user.userStatus
            session.permanent = True
            return redirect(url_for('index'))
    return render_template('login.html', error=error)


@auth.route('/telegram', methods=['GET'])
def telegram_login():
    return render_template('login_telegram.html', title='Вход через Telegram')


@auth.route('/telegram/verify', methods=['POST'])
def telegram_verify():
    payload = request.get_json(silent=True) or request.form
    code = payload.get('code', '')
    code = ''.join([char for char in code if char.isdigit()])
    if len(code) != 9:
        return jsonify({'error': 'Введите корректный 9-значный код.'}), 400

    now = datetime.utcnow()
    TelegramLoginCode.query.filter(TelegramLoginCode.expires_at < now).delete()
    db.session.commit()

    login_code = TelegramLoginCode.query.filter_by(code=code, is_used=False).first()
    if not login_code or login_code.expires_at < now:
        return jsonify({'error': 'Код недействителен или истек.'}), 400

    telegram_username = login_code.telegram_username
    user = User.get_user_by_telegram_username(telegram_username)
    if user is None:
        user = User.get_user_by_username(telegram_username)
        if user is None:
            user = User.add_telegram_user(telegram_username, userStatus='user')
        elif not user.telegram_username:
            user.telegram_username = telegram_username
            db.session.commit()

    login_code.is_used = True
    db.session.commit()

    session['user_id'] = user.id
    session['username'] = user.username
    session['role'] = user.userStatus
    session.permanent = True
    return jsonify({'redirect_url': url_for('index')})


@auth.route('/logout')
def logout():
    session.pop('user_id', None)
    session.pop('username', None)
    session.pop('role', None)
    session.pop('reset_code', None)
    return redirect(url_for('auth.login'))


@auth.route('/add_user', methods=['POST'])
def add_user():
    username = request.form['username']
    password = request.form['password']
    userStatus = request.form['role']
    password_hash = generate_password_hash(password)
    User.add_user(username=username, userpassword=password_hash,
                  userStatus=userStatus)
    return jsonify({'message': 'Пользователь успешно добавлен'})
