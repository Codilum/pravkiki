document.addEventListener("DOMContentLoaded", function () {
    const phraseID = document.getElementById("phraseId").value;
    loadViews(phraseID);

    loadChart(phraseID, "all_time");

    document.querySelectorAll(".filter-btn").forEach((button) => {
        button.addEventListener("click", function () {
            const interval = this.getAttribute("data-interval");

            // Вызов загрузки данных для выбранного интервала
            loadBudgetData(phraseID, interval);
        });
    });

    // Получение текущего статуса фразы
    $.ajax({
        url: `/get_all_views/${phraseID}`,
        type: "GET",
        success: function (response) {
            const phraseStatus = response.phraseStatus;
            const togglePhraseStatusBtn = document.getElementById("togglePhraseStatusBtn");
            togglePhraseStatusBtn.innerText = phraseStatus;
        },
        error: function (error) {
            console.error("Ошибка при загрузке статуса фразы:", error);
        },
    });

    // Обработка нажатия на кнопку для смены статуса
    document.getElementById("togglePhraseStatusBtn").addEventListener("click", function () {
        $.ajax({
            url: `/toggle_phrase_status/${phraseID}`,
            type: "PUT",
            success: function (response) {
                const newPhraseStatus = response.newPhraseStatus;
                const togglePhraseStatusBtn = document.getElementById("togglePhraseStatusBtn");
                togglePhraseStatusBtn.innerText = newPhraseStatus;
            },
            error: function (error) {
                console.error("Ошибка при смене статуса фразы:", error);
            },
        });
    });

    // Обработка нажатия на кнопки выбора интервала
    document.querySelectorAll(".interval-btn").forEach((button) => {
        button.addEventListener("click", function () {
            const interval = this.getAttribute("data-interval");
            loadChart(phraseID, interval);
        });
    });
});
const phraseID = document.getElementById("phraseId").value;
function loadViews(phraseId) {
    $.ajax({
        url: `/get_all_views/${phraseId}`,
        type: "GET",
        success: function (response) {
            console.log("Получены данные кликов:", response); // Отладочное сообщение
            const container = document.getElementById("phraseDetailBlocksContainer");
            container.innerHTML = "";
            response.views.forEach((view) => {
                const block = document.createElement("div");
                block.className = "view-block";

                const dateOfCreation = document.createElement("div");
                dateOfCreation.classList.add("view-column");
                dateOfCreation.innerHTML = `${view.dateOfCreation}`;

                const viewsBefore = document.createElement("div");
                viewsBefore.classList.add("view-column");
                viewsBefore.innerHTML = `${view.views_before}`;

                const viewsAfter = document.createElement("div");
                viewsAfter.classList.add("view-column");
                viewsAfter.innerHTML = `${view.views_after}`;

                const viewDifference = document.createElement("div");
                viewDifference.classList.add("view-column");
                viewDifference.innerHTML = `${view.difference}`;

                const arrow = document.createElement("i");
                arrow.classList.add("arrow-icon");
                if (view.difference < 0) {
                    arrow.classList.add("fas", "fa-arrow-down", "red-arrow");
                } else {
                    viewDifference.innerHTML = `+${view.difference}`;
                    arrow.classList.add("fas", "fa-arrow-up", "green-arrow");
                }

                viewDifference.appendChild(arrow);

                block.appendChild(dateOfCreation);
                block.appendChild(viewsBefore);
                block.appendChild(viewsAfter);
                block.appendChild(viewDifference);
                container.appendChild(block);
            });
        },
        error: function (error) {
            console.error("Ошибка при загрузке фраз:", error); // Отладочное сообщение
            alert("Ошибка при загрузке фраз");
        },
    });
}
function loadChart(phraseId, interval) {
    $.ajax({
        url: `/get_position_data/${phraseId}?interval=${interval}`,
        type: "GET",
        success: function (response) {
            console.log("Получены данные для графика:", response);

            const chartContainer = document.getElementById("chartContainer");
            const intervalButtons = document.getElementById("intervalButtons");

            if (!Array.isArray(response.dates) || !Array.isArray(response.positions_after)) {
                console.error("Полученные данные не соответствуют ожидаемому формату.");
                alert("Ошибка при получении данных для графика.");
                return;
            }

            if (response.dates.length === 0 || response.positions_after.length === 0) {
                console.error("Нет данных для отображения.");
                chartContainer.style.display = "none";
                return;
            }

            // Фильтруем данные и оставляем только те, которые в диапазоне [1, 100]
            const filteredDatesAndPositions = response.dates
                .map((date, index) => {
                    const value = response.positions_after[index];
                    // Пропускаем значения, не попадающие в диапазон [1, 100]
                    if (value < 1 || value > 100) {
                        return null; // Убираем такие элементы
                    }
                    return { date, value };
                })
                .filter((item) => item !== null); // Убираем все null элементы

            if (filteredDatesAndPositions.length === 0) {
                console.error("Нет данных в указанном диапазоне для отображения.");
                chartContainer.style.display = "none";
                return;
            } else {
                chartContainer.style.display = "flex";
                intervalButtons.style.display = "block";
            }

            // Перезаписываем данные с учетом фильтрации
            let filteredDates = filteredDatesAndPositions.map((item) => item.date);
            let filteredPositions = filteredDatesAndPositions.map((item) => item.value);

            // Реверсируем данные
            filteredDates.reverse();
            filteredPositions.reverse();

            console.log("filteredDates (реверс)", filteredDates);
            console.log("filteredPositions (реверс)", filteredPositions);

            // Обрабатываем данные для графика
            const filteredData = filteredPositions.map((value, index) => {
                if (index === 0) {
                    return {
                        value,
                        topBase: value,
                        bottomBase: 0,
                        color: "green",
                    };
                }

                const prevValue = filteredPositions[index - 1];
                let topBase, bottomBase, color;

                if (value < prevValue) {
                    topBase = prevValue - value;
                    bottomBase = value;
                    color = "red";
                } else {
                    topBase = value - prevValue;
                    if (topBase === 0) {
                        topBase = 1;
                    }
                    bottomBase = prevValue;
                    color = "green";
                }

                return { value, topBase, bottomBase, color };
            });

            console.log("filteredData", filteredData);

            const bottomBaseData = filteredData.map((item) => item.topBase);
            const topBaseData = filteredData.map((item) => item.bottomBase);
            const colors = filteredData.map((item) => item.color);
            const initialZoomEnd = filteredDates.length > 15 ? 65 : 100;

            // Конфигурация графика
            const option = {
                title: {
                    text: "График позиций",
                    left: "center",
                },
                tooltip: {
                    trigger: "axis",
                    axisPointer: {
                        type: "shadow",
                    },
                    formatter: function (params) {
                        var tar = params[0];
                        return (
                            tar.name +
                            "<br/>" +
                            "Позиция" +
                            " : " +
                            filteredData[tar.dataIndex].value
                        );
                    },
                },
                grid: {
                    left: "3%",
                    right: "4%",
                    bottom: "3%",
                    containLabel: true,
                },
                xAxis: {
                    type: "category",
                    splitLine: { show: false },
                    data: filteredDates,
                },
                yAxis: {
                    type: "value",
                    position: "right",
                    min: 0,
                    max: 100,
                    inverse: true,
                },
                dataZoom: [
                    {
                        type: "slider",
                        start: 0,
                        end: initialZoomEnd,
                    },
                    {
                        type: "inside",
                        start: 0,
                        end: initialZoomEnd,
                    },
                ],
                series: [
                    {
                        name: "Value",
                        type: "bar",
                        stack: "Total",
                        itemStyle: {
                            borderColor: "transparent",
                            color: "transparent",
                        },
                        emphasis: {
                            itemStyle: {
                                borderColor: "transparent",
                                color: "transparent",
                            },
                        },
                        data: topBaseData,
                    },
                    {
                        name: "Life Cost",
                        type: "bar",
                        stack: "Total",
                        label: {
                            show: false,
                            position: "bottom",
                            formatter: function (params) {
                                return filteredData[params.dataIndex].value;
                            },
                        },
                        itemStyle: {
                            borderColor: "transparent",
                            color: function (params) {
                                return colors[params.dataIndex];
                            },
                        },
                        data: bottomBaseData,
                    },
                ],
            };

            // Инициализация графика ECharts
            const chartDom = document.getElementById("positionChart");
            const myChart = echarts.init(chartDom);
            myChart.setOption(option);
        },
        error: function (error) {
            console.error("Ошибка при загрузке данных для графика:", error);
            alert("Ошибка при загрузке данных для графика");
        },
    });
}

// function loadChart(phraseId, interval) {
//     $.ajax({
//         url: `/get_position_data/${phraseId}?interval=${interval}`,
//         type: "GET",
//         success: function (response) {
//             console.log("Получены данные для графика:", response);

//             const chartContainer = document.getElementById("chartContainer");
//             const intervalButtons = document.getElementById("intervalButtons");

//             if (!Array.isArray(response.dates) || !Array.isArray(response.positions_after)) {
//                 console.error("Полученные данные не соответствуют ожидаемому формату.");
//                 alert("Ошибка при получении данных для графика.");
//                 return;
//             }

//             if (response.dates.length === 0 || response.positions_after.length === 0) {
//                 console.error("Нет данных для отображения.");
//                 chartContainer.style.display = "none"; // Скрыть контейнер графика
//                 intervalButtons.style.display = "none"; // Скрыть кнопки интервалов
//                 return;
//             }

//             // Фильтрация данных по диапазону 1-100
//             const filteredData = response.positions_after
//                 .map((value, index) => {
//                     if (value >= 1 && value <= 100) {
//                         return { value, index };
//                     }
//                     return null;
//                 })
//                 .filter((item) => item !== null);

//             // Если все данные отфильтрованы, прекращаем работу
//             if (filteredData.length === 0) {
//                 console.error("Нет данных в указанном диапазоне для отображения.");
//                 chartContainer.style.display = "none";
//                 intervalButtons.style.display = "none";
//                 return;
//             } else {
//                 chartContainer.style.display = "flex";
//                 intervalButtons.style.display = "block";
//             }

//             // Переформатируем отфильтрованные данные
//             const filteredPositions = filteredData.map((item) => item.value);
//             const filteredDates = filteredData.map((item) => response.dates[item.index]);
//             const formattedDates = filteredDates
//                 .map((date, index, array) => {
//                     if (index === array.length - 1) {
//                         return moment(date, "DD.MM.YYYY").locale("ru").format("DD.MM YYYY");
//                     } else {
//                         return moment(date, "DD.MM.YYYY").locale("ru").format("DD.MM YYYY");
//                     }
//                 })
//                 .reverse();

//             // Установите ширину графика, чтобы включить все данные
//             const chartWidth = formattedDates.length * 120; // Измените умножитель по необходимости
//             document.getElementById("positionChart").style.width = `${chartWidth}px`;

//             const chartDom = document.getElementById("positionChart");
//             const myChart = echarts.init(chartDom);
//             const initialZoomEnd = formattedDates.length > 15 ? 85 : 100;
//             const option = {
//                 title: {
//                     text: "позиции по времени",
//                     left: "center",
//                 },
//                 tooltip: {
//                     trigger: "axis",
//                 },
//                 xAxis: {
//                     type: "category",
//                     boundaryGap: false,
//                     data: formattedDates,
//                 },
//                 yAxis: {
//                     type: "value",
//                     position: "right",
//                     min: 0, // Минимальное значение оси Y
//                     max: 100, // Максимальное значение оси Y
//                     inverse: true,
//                 },
//                 series: [
//                     {
//                         name: "Позиции",
//                         type: "line",
//                         symbolSize: 7,
//                         smooth: false,
//                         data: filteredPositions.reverse(),
//                         lineStyle: {
//                             width: 4,
//                         },
//                     },
//                 ],
//                 grid: {
//                     left: "3%",
//                     right: "4%",
//                     bottom: "3%",
//                     containLabel: true,
//                 },
//                 dataZoom: [
//                     {
//                         type: "inside",
//                         start: 0,
//                         end: initialZoomEnd, // начальный zoom меньше
//                         zoomLock: true,
//                     },
//                 ],
//             };

//             myChart.setOption(option);
//             window.addEventListener("resize", myChart.resize);
//         },
//         error: function (error) {
//             console.error("Ошибка при загрузке данных для графика:", error);
//             alert("Ошибка при загрузке данных для графика");
//         },
//     });
// }

// function loadChart(phraseId, interval) {
//     $.ajax({
//         url: `/get_position_data/${phraseId}?interval=${interval}`,
//         type: "GET",
//         success: function (response) {
//             console.log("Получены данные для графика:", response);

//             const chartContainer = document.getElementById("chartContainer");
//             const intervalButtons = document.getElementById("intervalButtons");

//             if (!Array.isArray(response.dates) || !Array.isArray(response.positions_after)) {
//                 console.error("Полученные данные не соответствуют ожидаемому формату.");
//                 alert("Ошибка при получении данных для графика.");
//                 return;
//             }

//             if (response.dates.length === 0 || response.positions_after.length === 0) {
//                 console.error("Нет данных для отображения.");
//                 chartContainer.style.display = "none"; // Скрыть контейнер графика
//                 intervalButtons.style.display = "none"; // Скрыть кнопки интервалов
//                 return;
//             }

//             // Фильтрация данных по диапазону 1-100
//             const filteredData = response.positions_after
//                 .map((value, index) => {
//                     if (value >= 1 && value <= 100) {
//                         return { value, index };
//                     }
//                     return null;
//                 })
//                 .filter((item) => item !== null);

//             // Если все данные отфильтрованы, прекращаем работу
//             if (filteredData.length === 0) {
//                 console.error("Нет данных в указанном диапазоне для отображения.");
//                 chartContainer.style.display = "none";
//                 intervalButtons.style.display = "none";
//                 return;
//             } else {
//                 chartContainer.style.display = "flex";
//                 intervalButtons.style.display = "block";
//             }

//             // Переформатируем отфильтрованные данные
//             const filteredPositions = filteredData.map((item) => item.value);
//             const filteredDates = filteredData.map((item) => response.dates[item.index]);
//             const formattedDates = filteredDates
//                 .map((date, index, array) => {
//                     return moment(date, "DD.MM.YYYY").locale("ru").format("DD.MM YYYY");
//                 })
//                 .reverse();

//             // Установите ширину графика, чтобы включить все данные
//             const chartWidth = formattedDates.length * 120; // Измените умножитель по необходимости
//             document.getElementById("positionChart").style.width = `${chartWidth}px`;

//             const chartDom = document.getElementById("positionChart");
//             const myChart = echarts.init(chartDom);

//             // Логика для определения цвета каждого квадратика (зеленый или красный)
//             const positionChanges = filteredPositions.map((value, index) => {
//                 if (index === 0) return "green"; // Начальный элемент всегда зеленый (или можно оставить как есть)
//                 return value > filteredPositions[index - 1] ? "green" : "red";
//             });

//             const option = {
//                 title: {
//                     text: "позиции по времени",
//                     left: "center",
//                 },
//                 tooltip: {
//                     trigger: "axis",
//                 },
//                 xAxis: {
//                     type: "category",
//                     boundaryGap: false,
//                     data: formattedDates,
//                 },
//                 yAxis: {
//                     type: "value",
//                     position: "right",
//                     min: 0, // Минимальное значение оси Y
//                     max: 100, // Максимальное значение оси Y
//                     inverse: true,
//                 },
//                 series: [
//                     {
//                         name: "Позиции",
//                         type: "scatter",
//                         symbolSize: 10, // Размер квадратиков
//                         data: filteredPositions.map((value, index) => ({
//                             value: value,
//                             itemStyle: {
//                                 color: positionChanges[index], // Цвет квадратика в зависимости от изменения
//                             },
//                         })),
//                     },
//                 ],
//                 grid: {
//                     left: "3%",
//                     right: "4%",
//                     bottom: "3%",
//                     containLabel: true,
//                 },
//             };

//             myChart.setOption(option);
//             window.addEventListener("resize", myChart.resize);
//         },
//         error: function (error) {
//             console.error("Ошибка при загрузке данных для графика:", error);
//             alert("Ошибка при загрузке данных для графика");
//         },
//     });
// }

function hideBudgetDetailPopup() {
    document.getElementById("budgetDetailPopup").style.display = "none";
}
// Закрытие popup-а при клике вне его
window.onclick = function (event) {
    const budgetDetailPopup = document.getElementById("budgetDetailPopup");

    if (event.target === budgetDetailPopup) {
        hideBudgetDetailPopup();
    }
};
function showBudgetDetailPopup() {
    document.getElementById("budgetDetailPopup").style.display = "block";

    // Загрузка данных о бюджете
    loadBudgetData(phraseID);
}
document.getElementById("filterByDateBtn").addEventListener("click", function () {
    const startDate = document.getElementById("startDate").value;
    const endDate = document.getElementById("endDate").value;

    if (!startDate || !endDate) {
        alert("Пожалуйста, выберите обе даты");
        return;
    }

    loadBudgetData(phraseID, null, startDate, endDate);
});

function loadBudgetData(phraseID, interval = null, startDate = null, endDate = null) {
    let url = `/get_budget_details/${phraseID}`;

    if (interval) {
        url += `?interval=${interval}`;
    } else if (startDate && endDate) {
        url += `?start_date=${startDate}&end_date=${endDate}`;
    }

    $.ajax({
        url: url,
        type: "GET",
        success: function (response) {
            const tableBody = document.querySelector("#budgetDetailsTable tbody");
            tableBody.innerHTML = "";

            if (response.length === 0) {
                tableBody.innerHTML =
                    "<tr><td colspan='2' style='text-align:center'>Данные не найдены</td></tr>";
                return;
            }

            response.forEach((item) => {
                const row = document.createElement("tr");

                const dateCell = document.createElement("td");
                dateCell.textContent = item.dateOfCreation
                    .replace("T", " ")
                    .replace("-", ".")
                    .replace("-", ".")
                    .slice(0, 19);
                row.appendChild(dateCell);

                const amountCell = document.createElement("td");
                amountCell.textContent = item.amount + "р.";
                row.appendChild(amountCell);

                tableBody.appendChild(row);
            });
        },
        error: function (error) {
            console.error("Ошибка при загрузке данных бюджета:", error);
            alert("Ошибка при загрузке данных бюджета");
        },
    });
}
