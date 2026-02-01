from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime, timezone, timedelta
from werkzeug.security import generate_password_hash
import secrets
from flask_migrate import Migrate
app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:////Users/mikitaludchik/Documents/Работа/Проекты/FLFL/MainToServer/instance/database.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)
# Добавляем Migrate
migrate = Migrate(app, db)

user_client = db.Table('user_client',
                       db.Column('user_id', db.Integer, db.ForeignKey('user.id'), primary_key=True),
                       db.Column('client_id', db.Integer, db.ForeignKey('user.id'), primary_key=True))

report_site = db.Table('report_site',
                       db.Column('report_id', db.Integer, db.ForeignKey('report.id'), primary_key=True),
                       db.Column('site_id', db.Integer, db.ForeignKey('site.id'), primary_key=True))

report_phrase = db.Table('report_phrase',
                         db.Column('report_id', db.Integer, db.ForeignKey('report.id'), primary_key=True),
                         db.Column('phrase_id', db.Integer, db.ForeignKey('phrase.id'), primary_key=True))

user_site = db.Table('user_site',
                     db.Column('user_id', db.Integer, db.ForeignKey('user.id'), primary_key=True),
                     db.Column('site_id', db.Integer, db.ForeignKey('site.id'), primary_key=True))

from sqlalchemy import Numeric
class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(100), nullable=False, unique=True)
    userpassword = db.Column(db.String(100), nullable=False)
    userStatus = db.Column(db.String(50), nullable=False)
    telegram_username = db.Column(db.String(100), nullable=True)
    sites = db.relationship('Site', secondary=user_site, backref=db.backref('users', lazy=True))
    phrases = db.relationship('Phrase', backref='created_by', lazy=True, foreign_keys='Phrase.creator')
    balance = db.Column(Numeric(precision=10, scale=2), default=0.00)
    clients = db.relationship('User', secondary=user_client,
                              primaryjoin=id==user_client.c.user_id,
                              secondaryjoin=id==user_client.c.client_id,
                              backref=db.backref('client_of', lazy=True))

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'telegram_username': self.telegram_username,
            'userpassword': self.userpassword,
            'userStatus': self.userStatus,
            'balance': float(self.balance) if self.balance is not None else 0.0,
            'sites': [site.siteName for site in self.sites],
            'clients': [client.username for client in self.clients]
        }

    @staticmethod
    def add_user(username, password, userStatus='user'):
        user = User.query.filter_by(username=username).first()
        hashed_password = generate_password_hash(password)
        if user:
            user.userpassword = hashed_password
        else:
            new_user = User(username=username, userpassword=hashed_password, userStatus=userStatus)
            if userStatus == 'admin':
                all_sites = Site.query.all()
                new_user.sites.extend(all_sites)
            db.session.add(new_user)
            db.session.commit()

    @staticmethod
    def add_telegram_user(telegram_username, userStatus='user'):
        random_password = secrets.token_urlsafe(16)
        user = User.query.filter_by(username=telegram_username).first()
        if user:
            if not user.telegram_username:
                user.telegram_username = telegram_username
            user.userpassword = generate_password_hash(random_password)
        else:
            user = User(
                username=telegram_username,
                telegram_username=telegram_username,
                userpassword=generate_password_hash(random_password),
                userStatus=userStatus
            )
            db.session.add(user)
        db.session.commit()
        return user

    @staticmethod
    def update_user(username, new_username=None, new_password=None, new_userStatus=None, new_balance=None):
        user = User.query.filter_by(username=username).first()
        if user:
            if new_username:
                user.username = new_username
            if new_password:
                user.userpassword = generate_password_hash(new_password)
            if new_userStatus:
                user.userStatus = new_userStatus
            if new_balance is not None:
                user.balance = new_balance
            db.session.commit()

    @staticmethod
    def delete_user(user_id):
        user = User.query.filter_by(id=user_id).first()
        if user:
            if user.userStatus == 'admin':
                other_admins = User.query.filter(User.userStatus == 'admin', User.id != user.id).count()
                if other_admins == 0:
                    return "Нельзя удалить единственного админа"
            user.userStatus = 'deleted'
            db.session.commit()
        return True

    @staticmethod
    def get_user_by_username(username):
        return User.query.filter_by(username=username).first()

    @staticmethod
    def get_user_by_telegram_username(telegram_username):
        return User.query.filter_by(telegram_username=telegram_username).first()

    @staticmethod
    def get_user_by_id(id):
        user = User.query.filter_by(id=id).first()
        if user:
            return user.to_dict()
        else:
            return user

    @staticmethod
    def get_all_users():
        return [user.to_dict() for user in User.query.all()]

    @staticmethod
    def add_site_to_user(username, site_id):
        user = User.query.filter_by(username=username).first()
        site = Site.query.get(site_id)
        if user and site and site not in user.sites:
            user.sites.append(site)
            db.session.commit()

    @staticmethod
    def remove_site_from_user(username, site_id):
        user = User.query.filter_by(username=username).first()
        site = Site.query.get(site_id)
        if user and site and site in user.sites:
            user.sites.remove(site)
            db.session.commit()

    @staticmethod
    def add_client(user_id, client_id):
        user = User.query.get(user_id)
        client = User.query.get(client_id)
        if user and client and client not in user.clients:
            user.clients.append(client)
            db.session.commit()

    @staticmethod
    def remove_client(user_id, client_id):
        user = User.query.get(user_id)
        client = User.query.get(client_id)
        if user and client and client in user.clients:
            user.clients.remove(client)
            db.session.commit()

    def get_client_sites(self):
        """Получить уникальные сайты, привязанные к клиентам менеджера, в формате списка словарей."""
        client_sites = set()

        for client in self.clients:
            for site in client.sites:
                client_sites.add(site)

        sites_data = [site for site in client_sites]

        return sites_data

    @staticmethod
    def update_null_balances():
        users_with_null_balance = User.query.filter(User.balance == None).all()
        for user in users_with_null_balance:
            user.balance = 0
        db.session.commit()

class TelegramLoginCode(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(9), nullable=False, index=True)
    telegram_username = db.Column(db.String(100), nullable=False)
    chat_id = db.Column(db.String(50), nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    expires_at = db.Column(db.DateTime, nullable=False)
    is_used = db.Column(db.Boolean, default=False)

class Site(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    dateOfCreation = db.Column(db.DateTime, default=lambda: datetime.now(timezone(timedelta(hours=3))))
    siteName = db.Column(db.String(100), nullable=False)
    service = db.Column(db.String(100), nullable=False)
    region = db.Column(db.String(100), nullable=False)
    phrases = db.relationship('Phrase', backref='site', lazy=True)

    @staticmethod
    def add_site(site_name, service, region):
        new_site = Site(siteName=site_name, service=service, region=region)
        db.session.add(new_site)
        db.session.commit()
        admins = User.query.filter_by(userStatus='admin').all()
        for admin in admins:
            admin.sites.append(new_site)
        db.session.commit()

    @staticmethod
    def get_site_by_name(site_name):
        return Site.query.filter_by(siteName=site_name).first()

    @staticmethod
    def get_site_by_id(site_id):
        return Site.query.filter_by(id=site_id).first()

    @staticmethod
    def get_phrases_by_site_name(site_name):
        site = Site.get_site_by_name(site_name)
        return site.phrases if site else []

    @staticmethod
    def delete_site_by_name(site_name):
        site = Site.get_site_by_name(site_name)
        if site:
            for phrase in site.phrases:
                Phrase.delete_phrase(phrase.id)
            for user in site.users:
                user.sites.remove(site)
            db.session.delete(site)
            db.session.commit()

    @staticmethod
    def delete_site_by_id(site_id):
        try:
            site = Site.query.get(site_id)
            if site:
                # Удаление всех видов, связанных с фразами, связанных с сайтом
                for phrase in site.phrases:
                    views = View.query.filter_by(phrase_id=phrase.id).all()
                    for view in views:
                        db.session.delete(view)

                    # Удаление всех анализов, связанных с фразами
                    Analyze.query.filter_by(phrase_id=phrase.id).delete()

                    # Удаление самой фразы
                    db.session.delete(phrase)

                # Удаление сайта из всех пользователей
                for user in site.users:
                    user.sites.remove(site)

                # Удаление сайта
                db.session.delete(site)
                db.session.commit()
        except Exception as e:
            db.session.rollback()
            print(f"Ошибка при удалении сайта: {e}")
            raise

    @staticmethod
    def get_all_sites():
        return Site.query.all()

    @staticmethod
    def update_site_by_name(old_name, new_name):
        site = Site.get_site_by_name(old_name)
        if site:
            site.siteName = new_name
            db.session.commit()


class Phrase(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    dateOfCreation = db.Column(db.DateTime, default=lambda: datetime.now(timezone(timedelta(hours=3))))
    phraseText = db.Column(db.String(200), nullable=False)
    status = db.Column(db.String(50), nullable=False, default='пуск')
    views = db.relationship('View', backref='phrase', lazy=True)
    site_id = db.Column(db.Integer, db.ForeignKey('site.id'), nullable=False)
    ordered = db.Column(db.Integer, nullable=False, default=0)
    ctr = db.Column(db.Integer, nullable=False, default=0)
    daily = db.Column(db.Integer, nullable=False, default=0)
    creator = db.Column(db.String(100), db.ForeignKey('user.username'), nullable=False)
    analyze = db.relationship('Analyze', backref='phrase', lazy=True, cascade="all, delete-orphan")

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        db.session.add(self)
        db.session.flush()
        initial_view = View(phrase_id=self.id, views_before=0, views_after=0)
        db.session.add(initial_view)
        db.session.flush()
        initial_analyze = Analyze(phrase_id=self.id, position_before=0, position_after=0)
        db.session.add(initial_analyze)
        db.session.commit()

    def _to_dict(self):
        """ Преобразует объект Phrase в словарь. """
        return {
            'id': self.id,
            'dateOfCreation': self.dateOfCreation.isoformat() if self.dateOfCreation else None,
            'phraseText': self.phraseText,
            'status': self.status,
            'site_id': self.site_id,
            'ordered': self.ordered,
            'ctr': self.ctr,
            'daily': self.daily,
            'creator': self.creator
        }

    @staticmethod
    def add_phrase(site_name, phrase_text, status='пуск', creator=None, ordered=0, daily=0):
        site = Site.get_site_by_name(site_name)
        if site:
            new_phrase = Phrase(
                phraseText=phrase_text, site_id=site.id, status=status, creator=creator,
                ordered=ordered, daily=daily
            )
            db.session.add(new_phrase)
            db.session.commit()

    @staticmethod
    def delete_phrase(phrase_id):
        phrase = Phrase.query.get(phrase_id)
        if phrase:
            View.query.filter_by(phrase_id=phrase_id).delete()
            db.session.delete(phrase)
            db.session.commit()

    @staticmethod
    def increment_views(phrase_id):
        phrase = Phrase.query.get(phrase_id)
        if phrase:
            last_view = View.get_last_view_by_phrase_id(phrase.id)
            new_view = View(phrase_id=phrase.id, views_before=last_view.views_after,
                            views_after=last_view.views_after + 1)
            db.session.add(new_view)
            db.session.commit()

    @staticmethod
    def get_phrases_by_ids(phrase_ids):
        return Phrase.query.filter(Phrase.id.in_(phrase_ids)).all()

    @staticmethod
    def get_phrases_by_site_id(site_id):
        phrases = Phrase.query.filter_by(site_id=site_id).all()
        return phrases if phrases else []

    @staticmethod
    def get_phrase_by_id(phrase_id):
        return Phrase.query.filter_by(id=phrase_id).first()

    @staticmethod
    def get_phrases_with_status(status):
        phrases = Phrase.query.filter_by(status=status).all()
        return phrases


class Analyze(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    dateOfCreation = db.Column(db.DateTime, default=lambda: datetime.now(timezone(timedelta(hours=3))))
    position_before = db.Column(db.Integer, nullable=False)
    position_after = db.Column(db.Integer, nullable=False)
    difference = db.Column(db.Integer, nullable=False)
    phrase_id = db.Column(db.Integer, db.ForeignKey('phrase.id'), nullable=False)

    def __init__(self, **kwargs):
        if 'date' in kwargs:
            date = kwargs.pop('date')
            if date:
                current_time = datetime.utcnow().time()
                self.dateOfCreation = datetime.combine(date, current_time)
        super().__init__(**kwargs)
        self.difference = self.position_after - self.position_before

    @staticmethod
    def add_analysis(phrase_id, position_before, position_after, date=None):
        new_analysis = Analyze(
            phrase_id=phrase_id,
            position_before=position_before,
            position_after=position_after,
            date=date
        )
        db.session.add(new_analysis)
        db.session.commit()

    @staticmethod
    def get_analysis_by_id(analysis_id):
        return Analyze.query.get(analysis_id)

    @staticmethod
    def get_analyze_by_phrase_id(phrase_id):
        return Analyze.query.filter_by(phrase_id=phrase_id).all()

    @staticmethod
    def delete_positions_by_phrase_and_date(phrase_id, date):
        analyzes_to_delete = Analyze.query.filter_by(phrase_id=phrase_id).filter(db.func.date(Analyze.dateOfCreation) == date).all()
        for analyze in analyzes_to_delete:
            db.session.delete(analyze)
        db.session.commit()


class View(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    dateOfCreation = db.Column(db.DateTime, default=lambda: datetime.now(timezone(timedelta(hours=3))))
    views_before = db.Column(db.Integer, nullable=False)
    views_after = db.Column(db.Integer, nullable=False)
    difference = db.Column(db.Integer, nullable=False)
    phrase_id = db.Column(db.Integer, db.ForeignKey('phrase.id'), nullable=False)

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.difference = self.views_after - self.views_before

    @staticmethod
    def add_view(phrase_id, views_before, views_after):
        new_view = View(phrase_id=phrase_id,
                        views_before=views_before, views_after=views_after)
        db.session.add(new_view)
        db.session.commit()

    @staticmethod
    def get_last_view_by_phrase_id(phrase_id):
        return View.query.filter_by(phrase_id=phrase_id).order_by(View.dateOfCreation.desc()).first()

    @staticmethod
    def get_views_by_phrase_id(phrase_id):
        return View.query.filter_by(phrase_id=phrase_id).all()

    @staticmethod
    def get_last_views():
        subquery = db.session.query(
            View.phrase_id,
            db.func.max(View.dateOfCreation).label('max_date')
        ).group_by(View.phrase_id).subquery()

        return db.session.query(View).join(
            subquery,
            (View.phrase_id == subquery.c.phrase_id) & (
                View.dateOfCreation == subquery.c.max_date)
        ).all()


class Report(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    dateOfCreation = db.Column(db.DateTime, default=lambda: datetime.now(timezone(timedelta(hours=3))))
    reportName = db.Column(db.String(100), nullable=False)
    sites = db.relationship('Site', secondary=report_site, backref=db.backref('reports', lazy=True))
    phrases = db.relationship('Phrase', secondary=report_phrase, backref=db.backref('reports', lazy=True))

    @property
    def views(self):
        return sum(View.get_last_view_by_phrase_id(phrase.id).views_after for phrase in self.phrases)

    @staticmethod
    def add_report(report_name, site_ids, phrase_ids):
        new_report = Report(reportName=report_name)
        new_report.sites = Site.query.filter(Site.id.in_(site_ids)).all()
        new_report.phrases = Phrase.query.filter(Phrase.id.in_(phrase_ids)).all()
        db.session.add(new_report)
        db.session.commit()

    @staticmethod
    def get_report(report_id):
        return Report.query.get(report_id)

    @staticmethod
    def delete_report(report_id):
        report = Report.query.get(report_id)
        if report:
            db.session.delete(report)
            db.session.commit()

    @staticmethod
    def get_all_reports():
        return Report.query.all()

class Budget(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    dateOfCreation = db.Column(db.DateTime, default=lambda: datetime.now(timezone(timedelta(hours=3))))
    dateOfUpdate = db.Column(db.DateTime, default=lambda: datetime.now(timezone(timedelta(hours=3))), onupdate=lambda: datetime.now(timezone(timedelta(hours=3))))
    creatorID = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    amountPerP = db.Column(db.Float, nullable=False)
    stockAmount = db.Column(db.Float, nullable=False)
    siteID = db.Column(db.Integer, db.ForeignKey('site.id'), nullable=False)

    creator = db.relationship('User', backref=db.backref('budgets', lazy=True))
    site = db.relationship('Site', backref=db.backref('budgets', lazy=True))

    @staticmethod
    def add_budget(creator_id, site_id, amount_per_p, stock_amount):
        new_budget = Budget(
            creatorID=creator_id,
            siteID=site_id,
            amountPerP=amount_per_p,
            stockAmount=stock_amount
        )
        db.session.add(new_budget)
        db.session.commit()

    @staticmethod
    def update_budget(budget_id, new_amount_per_p=None, new_stock_amount=None):
        budget = Budget.query.get(budget_id)
        if budget:
            if new_amount_per_p is not None:
                budget.amountPerP = new_amount_per_p
            if new_stock_amount is not None:
                budget.stockAmount = new_stock_amount
            db.session.commit()
        return budget

    @staticmethod
    def get_budget_by_site_id(site_id):
        return Budget.query.filter_by(siteID=site_id).all()

    @staticmethod
    def get_all_budgets():
        return Budget.query.all()

class Transaction(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    dateOfCreation = db.Column(db.DateTime, default=lambda: datetime.now(timezone(timedelta(hours=3))))
    dateOfUpdate = db.Column(db.DateTime, default=lambda: datetime.now(timezone(timedelta(hours=3))), onupdate=lambda: datetime.now(timezone(timedelta(hours=3))))
    phraseID = db.Column(db.Integer, db.ForeignKey('phrase.id'), nullable=False)
    amount = db.Column(db.Numeric(precision=10, scale=2), nullable=False)

    phrase = db.relationship('Phrase', backref=db.backref('transactions', lazy=True))

    def to_dict(self):
        return {
            'id': self.id,
            'dateOfCreation': self.dateOfCreation.isoformat(),
            'dateOfUpdate': self.dateOfUpdate.isoformat() if self.dateOfUpdate else None,
            'phraseID': self.phraseID,
            'amount': float(self.amount)
        }

    @staticmethod
    def add_transaction(phrase_id, amount):
        new_transaction = Transaction(phraseID=phrase_id, amount=amount)
        db.session.add(new_transaction)
        db.session.commit()

    @staticmethod
    def update_transaction(transaction_id, new_amount=None):
        transaction = Transaction.query.get(transaction_id)
        if transaction and new_amount is not None:
            transaction.amount = new_amount
            db.session.commit()
        return transaction

    @staticmethod
    def get_transaction_by_id(transaction_id):
        transaction = Transaction.query.get(transaction_id)
        return transaction.to_dict() if transaction else None

    @staticmethod
    def get_transactions_by_phrase_id(phrase_id):
        transactions = Transaction.query.filter_by(phraseID=phrase_id).all()
        return [transaction.to_dict() for transaction in transactions]

    @staticmethod
    def get_all_transactions():
        transactions = Transaction.query.all()
        return [transaction.to_dict() for transaction in transactions]

if __name__ == '__main__':
    with app.app_context():
        db.create_all()

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
