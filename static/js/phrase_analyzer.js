$(document).ready(function () {
    let selectedPhrases = [];

    // Переключение между вводом файла и текста
    $('input[name="inputType"]').on('change', function () {
        const type = $(this).val();
        if (type === 'file') {
            $('#fileInputRow').show();
            $('#textInputRow').hide();
        } else {
            $('#fileInputRow').hide();
            $('#textInputRow').show();
        }
    });

    // Кнопка сброса
    $('#resetBtn').on('click', function () {
        $('#fileInputRow').show();
        $('#textInputRow').hide();
        $('#phrasesText').val('');
        $('#phrasesFile').val('');
        $('.phrase-block').removeClass('selected'); // Сбрасываем выделение
        selectedPhrases = []; // Очищаем массив выбранных фраз
    });

    // Отправка формы
    $('#checkForm').on('submit', function (e) {
        e.preventDefault();
        const formData = new FormData(this);

        // Показываем индикатор загрузки
        $('.btn[type="submit"]').prop('disabled', true).html('<i class="fas fa-spinner fa-spin"></i> проверка...');

        $.ajax({
            url: '/analyze-phrases',
            type: 'POST',
            data: formData,
            processData: false,
            contentType: false,
            success: function (response) {
                if (response.success) {
                    displayResults(response.results, response.domain, response.region);
                } else {
                    alert(response.error || 'Произошла ошибка при анализе фраз');
                }
            },
            error: function (xhr) {
                alert('Ошибка сервера: ' + (xhr.responseJSON?.error || 'Неизвестная ошибка'));
            },
            complete: function () {
                $('.btn[type="submit"]').prop('disabled', false).text('проверить');
            }
        });
    });

    // Отображение результатов
    function displayResults(resultsArray, domain, region) {
        selectedPhrases = []; // Очищаем массив перед новым отображением
        $('.main-container').empty(); // Очищаем контейнер перед добавлением новых результатов

        let html = `
            <div class="info-block block">
                <h3>Результаты для: ${domain} [${region.toUpperCase()}]</h3>
                <div class="phrase-block" style="margin-bottom: 10px">
                    <div class="phrase-status"><strong>#</strong></div>
                    <div class="phrase-text"><strong>фраза</strong></div>
                    <div class="phrase-position"><strong>позиция</strong></div>
                    <div class="phrase-url"><strong>url</strong></div>
                    <div class="phrase-status"><strong>статус</strong></div>
                </div>
                <div id="phraseBlocksContainer" class="phrase-blocks-container">
        `;

        resultsArray.forEach((item, index) => {
            html += `
                <div class="phrase-block" data-phrase='${JSON.stringify(item)}'>
                    <div class="phrase-status">${index + 1}</div>
                    <div class="phrase-text">${item.phrase || '-'}</div>
                    <div class="phrase-position">${item.position ?? '-'}</div>
                    <div class="phrase-url">${item.url ? `<a href="${item.url}" target="_blank">${item.url}</a>` : '-'}</div>
                    <div class="phrase-status">${item.status || '-'}</div>
                </div>
            `;
        });

        html += `</div></div>`;
        $('.main-container').append(html);

        // Обработчик клика для выбора фраз
        $('.phrase-block').on('click', function () {
            $(this).toggleClass('selected');
            const phraseData = JSON.parse($(this).attr('data-phrase'));
            if ($(this).hasClass('selected')) {
                // Добавляем фразу в массив, если выбрана
                selectedPhrases.push(phraseData);
            } else {
                // Удаляем фразу из массива, если выбор снят
                selectedPhrases = selectedPhrases.filter(p => p.phrase !== phraseData.phrase);
            }
        });

        // Показываем кнопку "Добавить в проект"
        $('#project-controls').show();
    }

    // Кнопка "Добавить в проект"
    $('#addToProjectBtn').on('click', function () {
        if (!selectedPhrases.length) {
            alert('Нет фраз для добавления.');
            return;
        }

        $('#addPhrasesPopup').show();

        // Получаем список сайтов для выбора
        $.get('/get_sites', function (data) {
            const $siteSelect = $('#siteSelect');
            const sites = data.sites;
            $siteSelect.empty();
            sites.forEach(site => {
                $siteSelect.append(`<option value="${site.id}">${site.siteName}</option>`);
            });
        });
    });

    // Отправка фраз в проект
    $('#addPhrasesForm').on('submit', function (e) {
        e.preventDefault();

        const siteId = $('#siteSelect').val();

        $.ajax({
            url: '/add-phrases-to-project',
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({ siteId, phrases: selectedPhrases }),
            success: function (res) {
                if (res.success) {
                    alert('Фразы добавлены в проект!');
                    $('#addPhrasesPopup').hide();
                    $('.phrase-block').removeClass('selected'); // Сбрасываем выделение
                    selectedPhrases = []; // Очищаем массив
                } else {
                    alert(res.error || 'Ошибка при добавлении фраз');
                }
            },
            error: function () {
                alert('Ошибка при добавлении фраз');
            }
        });
    });

    // Закрытие попапа по нажатию вне блока
    $(document).mouseup(function (e) {
        const popup = $("#addPhrasesPopup .popup-content");
        if (!popup.is(e.target) && popup.has(e.target).length === 0) {
            $('#addPhrasesPopup').hide();
        }
    });

    // Auto-resize textarea
    const textarea = document.getElementById('phrasesText');
    if (textarea) {
        textarea.addEventListener('input', function () {
            this.style.height = 'auto';
            this.style.height = this.scrollHeight + 'px';
        });
        // Trigger once to fit initial placeholder if needed
        textarea.style.height = 'auto';
        textarea.style.height = textarea.scrollHeight + 'px';
    }
});
