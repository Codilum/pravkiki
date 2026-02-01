function loadPhrases(days) {
    $.ajax({
        url: `/get_phrases_analyze/${days}`,
        type: "GET",
        success: function (response) {
            console.log("Получены данные фраз:", response);
            const container = document.getElementById("phrasesBlocksContainer");
            container.innerHTML = ""; // Очищаем контейнер перед загрузкой новых данных

            let lastPhrase = ""; // Для отслеживания последней фразы, чтобы избежать дубликатов

            response.phrases.forEach((phrase) => {
                const block = document.createElement("div");
                block.className = "phrases-block";

                const timeColumn = document.createElement("div");
                timeColumn.classList.add("phrases-column");
                timeColumn.innerHTML = `${phrase.time}`;

                const phraseColumn = document.createElement("div");
                phraseColumn.classList.add("phrases-column", "wide-column");
                phraseColumn.innerHTML = `${phrase.phrase}`;

                const platformColumn = document.createElement("div");
                platformColumn.classList.add("phrases-column");
                platformColumn.innerHTML = `${phrase.platform}`;

                const systemColumn = document.createElement("div");
                systemColumn.classList.add("phrases-column");
                systemColumn.innerHTML = `${phrase.system}`;

                const positionColumn = document.createElement("div");
                positionColumn.classList.add("phrases-column", "smallText");

                if (phrase.positions.length > 0) {
                    const initialPosition = phrase.positions[0];
                    const finalPosition = phrase.positions[phrase.positions.length - 1];
                    const previousPosition =
                        phrase.positions[phrase.positions.length - 2] || initialPosition;
                    let dynamicIcon = "";

                    if (finalPosition > previousPosition) {
                        dynamicIcon = '<i class="fas fa-arrow-up" style="color:green;"></i>';
                    } else if (finalPosition < previousPosition) {
                        dynamicIcon = '<i class="fas fa-arrow-down" style="color:red;"></i>';
                    } else {
                        dynamicIcon = '<i class="fas fa-equals" style="color:gray;"></i>';
                    }
                    const positionsString = `${dynamicIcon} ${finalPosition} / ${phrase.positions
                        .reverse()
                        .slice(1)
                        .join(", ")}`;
                    positionColumn.innerHTML = positionsString;
                } else {
                    positionColumn.innerHTML = "Нет данных за выбранный период";
                }

                if (phrase.phrase !== lastPhrase) {
                    block.appendChild(timeColumn);
                    block.appendChild(platformColumn);
                    block.appendChild(phraseColumn);
                    lastPhrase = phrase.phrase;
                } else {
                    block.appendChild(document.createElement("div"));
                    block.appendChild(document.createElement("div"));
                }
                block.appendChild(systemColumn);
                block.appendChild(positionColumn);

                container.appendChild(block);
            });

            document.getElementById("phrasesCount").innerText = response.phrases.length;
        },
        error: function (error) {
            console.error("Ошибка при загрузке фраз:", error);
            alert("Ошибка при загрузке фраз");
        },
    });
}

document.getElementById("downloadTable").addEventListener("click", function () {
    const rows = [];
    const headers = ["Время", "Домен", "Ключевая фраза", "Система", "Позиция"];

    rows.push(headers);

    const blocks = document.querySelectorAll("#phrasesBlocksContainer .phrases-block");

    blocks.forEach((block) => {
        const row = [];
        const columns = block.querySelectorAll(".phrases-column");

        columns.forEach((column, index) => {
            let text = column.innerText.trim();

            if (index === 4) {
                // Если это колонка с позициями
                const icon = column.querySelector("i");
                if (icon) {
                    const iconClass = icon.className;

                    // Определяем символ динамики на основе класса иконки
                    if (iconClass.includes("fa-arrow-up")) {
                        text = "⬆️ " + text;
                    } else if (iconClass.includes("fa-arrow-down")) {
                        text = "⬇️ " + text;
                    } else if (iconClass.includes("fa-equals")) {
                        text = "➖ " + text;
                    }
                }
            }

            row.push(text);
        });

        rows.push(row);
    });

    // Преобразуем массив строк в рабочий лист Excel
    const worksheet = XLSX.utils.aoa_to_sheet(rows);

    // Применяем стили к заголовкам
    const headerStyle = {
        font: { bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "4F81BD" } },
        alignment: { horizontal: "center" },
    };

    const dynamicStyle = (value) => {
        if (value.includes("⬆️")) {
            return { font: { color: { rgb: "008000" } }, alignment: { horizontal: "left" } };
        } else if (value.includes("⬇️")) {
            return { font: { color: { rgb: "FF0000" } }, alignment: { horizontal: "left" } };
        } else if (value.includes("➖")) {
            return { font: { color: { rgb: "808080" } }, alignment: { horizontal: "left" } };
        } else {
            return { alignment: { horizontal: "left" } };
        }
    };

    // Применяем стили к ячейкам
    Object.keys(worksheet).forEach((key) => {
        if (key[0] !== "!") {
            const cell = worksheet[key];
            const cellValue = cell.v;

            if (rows[0].includes(cellValue)) {
                // Заголовки
                cell.s = headerStyle;
            } else if (key.startsWith("E")) {
                // Колонка с динамикой (позиция)
                cell.s = dynamicStyle(cellValue);
            }
        }
    });

    // Устанавливаем ширину колонок
    worksheet["!cols"] = [
        { wch: 15 }, // Время
        { wch: 20 }, // Домен
        { wch: 30 }, // Ключевая фраза
        { wch: 20 }, // Система
        { wch: 20 }, // Позиция
    ];

    // Создаем рабочую книгу и добавляем лист
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Фразы");

    // Генерируем файл Excel и предлагаем его к скачиванию
    XLSX.writeFile(workbook, "Аналитика фраз.xlsx");
});

function isValidPosition(position) {
    const invalidPositions = [102];
    return !invalidPositions.includes(position) && position !== null && position !== undefined;
}
// Функция для загрузки всех фраз с деталями
function loadAllPhrasesWithDetails() {
    $.ajax({
        url: '/get_all_phrases_with_details',
        type: "GET",
        success: function (response) {
            console.log("Получены данные всех фраз с деталями:", response);
            const container = document.getElementById("allPhrasesBlocksContainer");
            container.innerHTML = ""; // Очищаем контейнер перед загрузкой новых данных

            // Собираем все уникальные даты из анализов и просмотров, исключая невалидные позиции
            const allDates = new Set();
            response.phrases.forEach(phrase => {
                phrase.analyzes.forEach(analyze => {
                    // Проверяем, что позиция валидна (не равна 102 и другим исключаемым значениям)
                    if (isValidPosition(analyze.position_after)) {
                        const date = analyze.date.split(' ')[0]; // Берем только дату без времени
                        allDates.add(date);
                    }
                });
                phrase.views.forEach(view => {
                    const date = view.date.split(' ')[0]; // Берем только дату без времени
                    allDates.add(date);
                });
            });

            // Преобразуем в массив и сортируем по дате
            const sortedDates = Array.from(allDates).sort((a, b) => new Date(a) - new Date(b));

            // Обновляем заголовки таблицы с датами
            updateAllPhrasesTableHeaders(sortedDates);

            // Заполняем таблицу данными
            response.phrases.forEach(phrase => {
                const block = document.createElement("div");
                block.className = "phrases-block all-phrases-row";

                // Checkbox
                const checkboxColumn = document.createElement("div");
                checkboxColumn.classList.add("phrases-column");
                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.className = "phrase-checkbox";
                checkbox.dataset.phraseId = phrase.phrase_id;
                checkboxColumn.appendChild(checkbox);
                block.appendChild(checkboxColumn);

                // Фраза
                const phraseColumn = document.createElement("div");
                phraseColumn.classList.add("phrases-column", "wide-column");
                phraseColumn.textContent = phrase.phrase_text;
                block.appendChild(phraseColumn);

                // Сайт
                const siteColumn = document.createElement("div");
                siteColumn.classList.add("phrases-column");
                siteColumn.textContent = phrase.site_name;
                block.appendChild(siteColumn);

                // Регион
                const regionColumn = document.createElement("div");
                regionColumn.classList.add("phrases-column");
                regionColumn.textContent = phrase.region;
                block.appendChild(regionColumn);

                // Статус
                const statusColumn = document.createElement("div");
                statusColumn.classList.add("phrases-column");

                const statusSpan = document.createElement("span");
                statusSpan.className = "status-label";
                // statusSpan.textContent = phrase.status;
                if (phrase.status === "пуск") {
                    statusSpan.innerHTML = `
                    <img src="https://media.tenor.com/2BLI5EO7yVAAAAAi/loading-image.gif"
                        alt="process"
                        style="vertical-align: middle; width: 15px; height: 15px; margin-right: 5px;">

                `;
                            } else {
                                statusSpan.innerHTML = `<img src="https://cdn-icons-png.flaticon.com/512/8212/8212742.png"
                        alt="stop"
                        style="vertical-align: middle; width: 17px; height: 17px; margin-right: 5px;">`;
                            }


                statusColumn.appendChild(statusSpan);
                block.appendChild(statusColumn);

                // Данные по датам
                sortedDates.forEach(date => {
                    const dateColumn = document.createElement("div");
                    dateColumn.classList.add("phrases-column", "date-column");

                    // Ищем данные анализов для этой даты
                    const analyzeForDate = phrase.analyzes.find(a => a.date.startsWith(date));
                    if (analyzeForDate && isValidPosition(analyzeForDate.position_after)) {
                        dateColumn.textContent = analyzeForDate.position_after;
                    } else {
                        dateColumn.textContent = "-";
                    }

                    block.appendChild(dateColumn);
                });

                container.appendChild(block);
            });

            document.getElementById("allPhrasesCount").innerText = response.total_phrases;
        },
        error: function (error) {
            console.error("Ошибка при загрузке всех фраз с деталями:", error);
            alert("Ошибка при загрузке всех фраз с деталями");
        }
    });
}

// Функция для обновления заголовков таблицы с датами
function updateAllPhrasesTableHeaders(dates) {
    const headerRow = document.querySelector(".all-phrases-header");

    // Удаляем старые колонки дат (если есть)
    const existingDateColumns = document.querySelectorAll(".all-phrases-header .date-header");
    existingDateColumns.forEach(col => col.remove());

    // Добавляем новые колонки дат
    dates.forEach(date => {
        const dateHeader = document.createElement("div");
        dateHeader.classList.add("phrases-column", "date-header");
        dateHeader.textContent = date;
        headerRow.appendChild(dateHeader);
    });
}

// Функция для скачивания второй таблицы
document.getElementById("downloadAllTableTwo").addEventListener("click", function () {
    const rows = [];
    const headers = ["Выбрать", "Ключевая фраза", "Сайт", "Регион", "Статус"];

    // Добавляем заголовки дат
    const dateHeaders = document.querySelectorAll(".all-phrases-header .date-header");
    dateHeaders.forEach(header => {
        headers.push(header.textContent);
    });

    rows.push(headers);

    // Собираем данные строк
    const blocks = document.querySelectorAll("#allPhrasesBlocksContainer .all-phrases-row");
    blocks.forEach(block => {
        const row = [];
        const columns = block.querySelectorAll(".phrases-column");

        columns.forEach(column => {
            // Для чекбокса добавляем "Да"/"Нет"
            if (column.querySelector("input[type='checkbox']")) {
                row.push(column.querySelector("input[type='checkbox']").checked ? "Да" : "Нет");
            } else {
                row.push(column.textContent.trim());
            }
        });

        rows.push(row);
    });

    // Преобразуем массив строк в рабочий лист Excel
    const worksheet = XLSX.utils.aoa_to_sheet(rows);

    // Применяем стили к заголовкам
    const headerStyle = {
        font: { bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "4F81BD" } },
        alignment: { horizontal: "center" }
    };

    // Применяем стили к ячейкам
    Object.keys(worksheet).forEach(key => {
        if (key[0] !== "!") {
            const cell = worksheet[key];
            const cellValue = cell.v;

            if (rows[0].includes(cellValue)) {
                // Заголовки
                cell.s = headerStyle;
            } else {
                // Обычные ячейки
                cell.s = { alignment: { horizontal: "left" } };
            }
        }
    });

    // Устанавливаем ширину колонок
    const colWidths = [
        { wch: 10 }, // Checkbox
        { wch: 30 }, // Фраза
        { wch: 20 }, // Сайт
        { wch: 15 }, // Регион
        { wch: 15 }  // Статус
    ];

    // Добавляем ширину для колонок дат
    const dateHeadersCount = headers.length - 5;
    for (let i = 0; i < dateHeadersCount; i++) {
        colWidths.push({ wch: 12 });
    }

    worksheet["!cols"] = colWidths;

    // Создаем рабочую книгу и добавляем лист
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Все фразы");

    // Генерируем файл Excel и предлагаем его к скачиванию
    XLSX.writeFile(workbook, "Все фразы с деталями.xlsx");
});

// Обработчик для выбора всех чекбоксов
document.getElementById("selectAllPhrases").addEventListener("change", function(e) {
    const checkboxes = document.querySelectorAll(".phrase-checkbox");
    checkboxes.forEach(checkbox => {
        checkbox.checked = e.target.checked;
    });
});
// Добавим эту функцию для сбора данных выбранных фраз
function getSelectedPhrasesData() {
    const selectedPhrases = [];
    document.querySelectorAll('.phrase-checkbox:checked').forEach(checkbox => {
        const phraseId = checkbox.dataset.phraseId;
        const phraseRow = checkbox.closest('.all-phrases-row');

        if (phraseRow) {
            const phraseText = phraseRow.querySelector('.wide-column').textContent;
            const siteName = phraseRow.querySelectorAll('.phrases-column')[2].textContent;
            const region = phraseRow.querySelectorAll('.phrases-column')[3].textContent;

            // Собираем данные по позициям для каждой даты
            const positionsData = {};
            const dateColumns = phraseRow.querySelectorAll('.date-column');
            const dateHeaders = document.querySelectorAll('.date-header');

            dateHeaders.forEach((header, index) => {
                const date = header.textContent;
                const position = dateColumns[index].textContent;
                if (position !== '-') {
                    positionsData[date] = parseInt(position);
                }
            });

            selectedPhrases.push({
                id: phraseId,
                text: phraseText,
                site: siteName,
                region: region,
                positions: positionsData
            });
        }
    });

    return selectedPhrases;
}

// Функция для построения комбинированного графика
function buildCombinedChart(selectedPhrases) {
    if (selectedPhrases.length === 0) {
        alert('Пожалуйста, выберите хотя бы одну фразу для построения графика');
        return;
    }

    // Собираем все уникальные даты из выбранных фраз
    const allDatesSet = new Set();
    selectedPhrases.forEach(phrase => {
        Object.keys(phrase.positions).forEach(date => {
            allDatesSet.add(date);
        });
    });

    const allDates = Array.from(allDatesSet).sort((a, b) => new Date(a) - new Date(b));

    // Подготавливаем данные для графика
    const series = selectedPhrases.map(phrase => {
        const data = allDates.map(date => {
            return phrase.positions[date] || null;
        });

        return {
            name: `${phrase.text} (${phrase.site})`,
            type: 'line',
            data: data,
            symbolSize: 8,
            lineStyle: {
                width: 3
            },
            emphasis: {
                focus: 'series'
            }
        };
    });

    // Настройки графика
    const option = {
        title: {
            text: 'Динамика позиций выбранных фраз',
            left: 'center'
        },
        tooltip: {
            trigger: 'axis',
            axisPointer: {
                type: 'cross',
                label: {
                    backgroundColor: '#6a7985'
                }
            }
        },
        legend: {
            data: selectedPhrases.map(phrase => `${phrase.text} (${phrase.site})`),
            type: 'scroll',
            orient: 'horizontal',
            bottom: 0,
            padding: [10, 50]
        },
        grid: {
            left: '3%',
            right: '4%',
            bottom: '15%',
            containLabel: true
        },
        xAxis: {
            type: 'category',
            boundaryGap: false,
            data: allDates
        },
        yAxis: {
            type: 'value',
            inverse: true,
            min: 1,
            max: 100,
            axisLabel: {
                formatter: '{value}'
            }
        },
        dataZoom: [
            {
                type: 'inside',
                start: 0,
                end: 100
            },
            {
                start: 0,
                end: 100
            }
        ],
        series: series
    };

    // Инициализация и отображение графика
    const chartDom = document.getElementById('combinedChartContainer');
    const myChart = echarts.init(chartDom);
    myChart.setOption(option);

    // Обработчик изменения размера окна
    window.addEventListener('resize', function() {
        myChart.resize();
    });
}

// Обработчик кнопки построения графика
document.getElementById('buildChartBtn').addEventListener('click', function() {
    const selectedPhrases = getSelectedPhrasesData();
    buildCombinedChart(selectedPhrases);
});
// Вызываем функцию при загрузке страницы
$(document).ready(function () {
    loadPhrases(7); // Загрузим данные за 7 дней по умолчанию
    loadAllPhrasesWithDetails(); // Загрузим все фразы с деталями

    $("#sevenDaysFilter").click(function () {
        loadPhrases(7);
    });

    $("#tenDaysFilter").click(function () {
        loadPhrases(10);
    });
});
// Вызываем функцию при загрузке страницы и для кнопок фильтров
$(document).ready(function () {
    loadPhrases(7); // Загрузим данные за 7 дней по умолчанию
    loadAllPhrasesWithDetails();
    $("#sevenDaysFilter").click(function () {
        loadPhrases(7);
    });

    $("#tenDaysFilter").click(function () {
        loadPhrases(10);
    });
});
