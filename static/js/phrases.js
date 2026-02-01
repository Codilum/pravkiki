function filterPhrases(status) {
    const activeBtn = document.querySelector(".status-btn.active");
    const clickedBtn = document.getElementById(`status${status === "Пуск" ? "Start" : "Stop"}`);

    if (activeBtn && activeBtn !== clickedBtn) {
        activeBtn.classList.remove("active");
    }

    clickedBtn.classList.toggle("active");

    const phrases = document.querySelectorAll(".phrase-block");
    phrases.forEach((phrase, index) => {
        const phraseStatus = phrase.dataset.status ? phrase.dataset.status.toLowerCase() : "";
        const filterStatus = status.toLowerCase();

        // Если это первый блок, оставляем его видимым
        if (index === 0) {
            phrase.style.display = "flex";
        } else {
            phrase.style.display = clickedBtn.classList.contains("active")
                ? phraseStatus === filterStatus
                    ? "flex"
                    : "none"
                : "flex";
        }
    });
}

let currentSortOrder = "default"; // По умолчанию сортировка не задана

document.getElementById("orderSelect").addEventListener("change", function () {
    const order = this.value;
    const siteId = document.getElementById("siteId").value;
    if (order === currentSortOrder) {
        currentSortOrder = "default"; // Если выбрана та же сортировка, сбрасываем её
    } else {
        currentSortOrder = order;
    }
    loadPhrases(siteId); // Перезагружаем фразы с новой сортировкой
});

function loadPhraseOptions(phrasesData) {
    const select = document.getElementById("phraseSelect");
    select.innerHTML = "<option value='all'>--Поиск--</option>";

    phrasesData.forEach((phrase) => {
        const option = document.createElement("option");
        option.value = phrase.phraseText;
        option.innerText = phrase.phraseText;
        select.appendChild(option);
    });
}

function selectPhrase() {
    const select = document.getElementById("phraseSelect");
    const selectedValue = select.value;

    const phrases = document.querySelectorAll(".phrase-block");
    phrases.forEach((phrase, index) => {
        const phraseText = phrase.querySelector(".phrase-text").innerText;
        if (index === 0) {
            phrase.style.display = "flex"; // Первый блок всегда видим
        } else {
            phrase.style.display =
                selectedValue === "all" || phraseText === selectedValue ? "flex" : "none";
        }
    });

    // Reset position filter when search is used
    document.getElementById("positionSelect").value = "all";
}

function loadPositionOptions(phrasesData) {
    const select = document.getElementById("positionSelect");
    const currentVal = select.value;
    select.innerHTML = "<option value='all'>--Позиция--</option>";

    const positions = new Set();
    phrasesData.forEach((phrase) => {
        if (phrase.last_analyze_position !== null) {
            const displayPos =
                phrase.last_analyze_position === 102 ? ">100" : phrase.last_analyze_position;
            positions.add(displayPos);
        }
    });

    const sortedPositions = Array.from(positions).sort((a, b) => {
        if (a === ">100") return 1;
        if (b === ">100") return -1;
        return a - b;
    });

    sortedPositions.forEach((pos) => {
        const option = document.createElement("option");
        option.value = pos;
        option.innerText = pos;
        select.appendChild(option);
    });

    if (positions.has(currentVal)) {
        select.value = currentVal;
    }
}

function filterPhrasesByPosition() {
    const select = document.getElementById("positionSelect");
    const selectedValue = select.value;

    const phrases = document.querySelectorAll(".phrase-block");
    phrases.forEach((phrase, index) => {
        const positionText = phrase.querySelector(".phrase-position").innerText;
        if (index === 0) {
            phrase.style.display = "flex";
        } else {
            phrase.style.display =
                selectedValue === "all" || positionText === selectedValue ? "flex" : "none";
        }
    });

    // Reset search filter when position is used
    document.getElementById("phraseSelect").value = "all";
}

function autoResizeTextarea(element) {
    element.style.height = "40px";
    element.style.height = element.scrollHeight + "px";
}

async function showPhrasePopup() {
    const popup = document.getElementById("phrasePopup");
    try {
        // Получаем список фраз из БД
        const response = await fetch("/api/get-analyze-phrases");
        if (response.ok) {
            const data = await response.json();
            const phraseSelect = document.getElementById("editPhraseSelection");
            data.phrases.forEach((phrase) => {
                const option = document.createElement("option");
                option.value = phrase;
                option.textContent = phrase;
                phraseSelect.appendChild(option);
            });
            popup.style.display = "block";
        } else {
            alert("Ошибка при загрузке фраз.");
        }
    } catch (error) {
        alert("Произошла ошибка: " + error.message);
    }
}

// Обработчик отправки формы
const form = document.getElementById("phraseForm");
form.addEventListener("submit", async function (event) {
    event.preventDefault();
    const newPhrase = document.getElementById("newPhrase").value;
    const siteId = document.getElementById("siteId").value;
    try {
        // Отправляем новую фразу на сервер
        const response = await fetch(`/api/add-alanyze-phrase/${siteId}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ phrase: newPhrase }),
        });

        if (response.ok) {
            hidePhraseAnalyzePopup();
            window.location.reload();
        } else {
            alert("Ошибка при добавлении фразы.");
        }
    } catch (error) {
        alert("Произошла ошибка: " + error.message);
    }
});

function showAddPhrasePopup() {
    document.getElementById("addPhrasePopup").style.display = "block";
}
function hidePhraseAnalyzePopup() {
    document.getElementById("phrasePopup").style.display = "none";
}
function hideAddPhrasePopup() {
    document.getElementById("addPhrasePopup").style.display = "none";
}
function showExpressAnalysisPopup() {
    document.getElementById("expressAnalysisPopup").style.display = "block";
}
function hideExpressAnalysisPopup() {
    document.getElementById("expressPhraseName").value = "";
    document.getElementById("expressAnalysisPopup").style.display = "none";
}
function showEditPhrasePopup(phraseId, phraseText, totalViews, completedViews, dailyViews, ctr) {
    document.getElementById("editPhraseId").value = phraseId;
    document.getElementById("editPhraseName").value = phraseText;
    document.getElementById("editPhraseTotalViews").value = totalViews;
    document.getElementById("editPhraseCompletedViews").value = completedViews;
    document.getElementById("editPhraseDailyViews").value = dailyViews;
    document.getElementById("editPhraseCTR").value = ctr;
    document.getElementById("editPhrasePopup").style.display = "block";
}

function hideEditPhrasePopup() {
    document.getElementById("editPhrasePopup").style.display = "none";
}
document.getElementById("addPhraseForm").addEventListener("submit", function (e) {
    e.preventDefault();
    const phraseText = document.getElementById("phraseName").value;
    const siteId = document.getElementById("siteId").value;
    const phraseStatus = document.getElementById("phraseStatus").value;
    const totalViews = document.getElementById("phraseTotalViews").value;
    const dailyViews = document.getElementById("phraseDailyViews").value;
    const ctr = document.getElementById("phraseCTR").value;
    $.ajax({
        url: `/add_phrase/${siteId}`,
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            phraseText: phraseText,
            status: phraseStatus,
            totalViews: totalViews,
            dailyViews: dailyViews,
            ctr: ctr,
        }),
        success: function (response) {
            hideAddPhrasePopup();
            loadPhrases(siteId);
        },
        error: function (error) {
            console.error("Ошибка при добавлении фразы:", error);
            alert("Ошибка при добавлении фразы");
            hideAddPhrasePopup();
        },
    });
});

document.getElementById("editPhraseForm").addEventListener("submit", function (e) {
    e.preventDefault();
    const phraseId = document.getElementById("editPhraseId").value;
    const phraseText = document.getElementById("editPhraseName").value;
    const totalViews = document.getElementById("editPhraseTotalViews").value;
    const dailyViews = document.getElementById("editPhraseDailyViews").value;
    const phraseStatus = document.getElementById("editPhraseStatus").value;
    const ctr = document.getElementById("editPhraseCTR").value;
    const views = document.getElementById("editPhraseCompletedViews").value;
    $.ajax({
        url: `/edit_phrase/${phraseId}`,
        type: "PUT",
        contentType: "application/json",
        data: JSON.stringify({
            phraseText: phraseText,
            status: phraseStatus,
            totalViews: totalViews,
            dailyViews: dailyViews,
            ctr: ctr,
            views: views,
        }),
        success: function (response) {
            hideEditPhrasePopup();
            loadPhrases(document.getElementById("siteId").value);
        },
        error: function (error) {
            console.error("Ошибка при изменении фразы:", error);
            alert("Ошибка при изменении фразы");
        },
    });
});
document.getElementById("expressAnalysisForm").addEventListener("submit", function (e) {
    e.preventDefault();
    Swal.fire({
        title: "Собираю данные...",
        text: "Пожалуйста, подождите.",
        didOpen: () => {
            Swal.showLoading();
        },
    });
    const phraseText = document.getElementById("expressPhraseName").value;
    const siteID = document.getElementById("siteId").value;
    $.ajax({
        url: `/express_analysis/${siteID}/${phraseText}`,
        type: "GET",
        contentType: "application/json",
        success: function (response) {
            // Закрываем предыдущее сообщение
            Swal.close();
            // Показываем результат
            Swal.fire({
                title: "Результат",
                text: `Позиция фразы: ${response.message}`,
                icon: "info",
            });
            hideExpressAnalysisPopup();
            loadPhrases(siteID);
        },
        error: function (error) {
            console.error("Ошибка при экспресс анализе фразы:", error);
            Swal.close();
            Swal.fire({
                title: "Ошибка",
                text: "Ошибка при получении позиции фразы",
                icon: "error",
            });
            hideExpressAnalysisPopup();
        },
    });
});
// Закрытие popup-а при клике вне его
window.onclick = function (event) {
    const addPopup = document.getElementById("addPhrasePopup");
    const editPopup = document.getElementById("editPhrasePopup");
    const expressPopup = document.getElementById("expressAnalysisPopup");
    const phrasePopup = document.getElementById("phrasePopup");
    if (event.target === addPopup) {
        hideAddPhrasePopup();
    } else if (event.target === editPopup) {
        hideEditPhrasePopup();
    } else if (event.target === expressPopup) {
        hideExpressAnalysisPopup();
    } else if (event.target === phrasePopup) {
        hidePhraseAnalyzePopup();
    }
};
function loadPhrases(siteId) {
    $.ajax({
        url: `/get_phrases/${siteId}`,
        type: "GET",
        data: { sort: currentSortOrder },
        success: function (response) {
            const container = document.getElementById("phraseBlocksContainer");
            const phraseCount = document.getElementById("phraseCount");
            container.innerHTML = "";
            phraseCount.innerHTML = response.phrases.length;

            response.phrases.forEach((phrase) => {
                const block = document.createElement("div");
                block.className = "phrase-block";
                block.setAttribute("data-id", phrase.id);
                block.setAttribute("data-status", phrase.status);
                block.onclick = function () {
                    window.location.href = `/phraseDetails/${phrase.id}`;
                };

                const status = document.createElement("div");
                status.classList.add("phrase-status");
                //https://media.tenor.com/CrhrU7ebGucAAAAi/unless-you-include-this.gif
                if (phrase.status === "пуск") {
                    status.innerHTML = `
        <img src="https://media.tenor.com/2BLI5EO7yVAAAAAi/loading-image.gif"
             alt="process"
             style="vertical-align: middle; width: 15px; height: 15px; margin-right: 5px;">
        ${phrase.status}
    `;
                } else {
                    status.innerHTML = `<img src="https://cdn-icons-png.flaticon.com/512/8212/8212742.png"
             alt="stop"
             style="vertical-align: middle; width: 17px; height: 17px; margin-right: 5px;">${phrase.status}`;
                }

                // Добавьте элемент на страницу
                document.body.appendChild(status);

                const text = document.createElement("div");
                text.classList.add("phrase-text");
                text.innerHTML = `${phrase.phraseText}`;

                const orderedViews = document.createElement("div");
                orderedViews.classList.add("phrase-views");
                orderedViews.innerHTML = `${phrase.ordered}`;

                const completedViews = document.createElement("div");
                completedViews.classList.add("phrase-views");
                completedViews.innerHTML = `${phrase.views}`;

                const dailyViews = document.createElement("div");
                dailyViews.classList.add("phrase-daily");
                dailyViews.innerHTML = `${phrase.daily}`;

                const ctr = document.createElement("div");
                ctr.classList.add("phrase-ctr");
                ctr.innerHTML = `${phrase.ctr.toFixed(2)}%`;

                const editDate = document.createElement("div");
                editDate.classList.add("phrase-date");
                editDate.innerHTML = `${phrase.editDate}`;

                const position = document.createElement("div");
                position.classList.add("phrase-position");

                // Условие для проверки и отображения значения
                const displayPosition =
                    phrase.last_analyze_position === 102 ? ">100" : phrase.last_analyze_position;

                // Устанавливаем innerHTML с учетом условия
                position.innerHTML = displayPosition;

                const actions = document.createElement("div");
                actions.className = "phrase-actions";

                if (role === "user") {
                    const analyzeButton = document.createElement("button");
                    analyzeButton.innerHTML = "&nbsp;Аналитика&nbsp;";
                    actions.appendChild(analyzeButton);
                } else {
                    // Для других ролей добавляем все кнопки
                    const analyzeButton = document.createElement("button");
                    analyzeButton.innerHTML = "&nbsp;A&nbsp;";
                    analyzeButton.onclick = function (event) {
                        event.stopPropagation();
                        getPosition(phrase.id);
                    };

                    const decrementButton = document.createElement("button");
                    decrementButton.innerHTML = "&nbsp;-1&nbsp;";
                    decrementButton.onclick = function (event) {
                        event.stopPropagation();
                        decrementViews(phrase.id);
                    };

                    const incrementButton = document.createElement("button");
                    incrementButton.innerHTML = "&nbsp;+1&nbsp;";
                    incrementButton.onclick = function (event) {
                        event.stopPropagation();
                        incrementViews(phrase.id);
                    };

                    const editButton = document.createElement("button");
                    editButton.innerHTML = "изменить";
                    editButton.onclick = function (event) {
                        event.stopPropagation();
                        showEditPhrasePopup(
                            phrase.id,
                            phrase.phraseText,
                            phrase.ordered,
                            phrase.views,
                            phrase.daily,
                            phrase.ctr
                        );
                    };

                    const deleteButton = document.createElement("button");
                    deleteButton.innerHTML = "удалить";
                    deleteButton.onclick = function (event) {
                        event.stopPropagation();
                        deletePhrase(phrase.id);
                    };

                    actions.appendChild(analyzeButton);
                    actions.appendChild(decrementButton);
                    actions.appendChild(incrementButton);
                    actions.appendChild(editButton);
                    actions.appendChild(deleteButton);
                }

                block.appendChild(status);
                block.appendChild(text);
                block.appendChild(orderedViews);
                block.appendChild(completedViews);
                block.appendChild(dailyViews);
                block.appendChild(ctr);
                block.appendChild(editDate);
                block.appendChild(position);
                block.appendChild(actions);

                container.appendChild(block);
            });

            // Добавление опций после получения данных
            loadPhraseOptions(response.phrases);
            loadPositionOptions(response.phrases);
        },
        error: function (error) {
            console.error("Ошибка при загрузке фраз:", error);
            alert("Ошибка при загрузке фраз");
        },
    });
}

function decrementViews(phraseId) {
    $.ajax({
        url: `/decrement_views/${phraseId}`,
        type: "POST",
        success: function (response) {
            const siteId = document.getElementById("siteId").value;
            loadPhrases(siteId); // Перезагрузка списка фраз
        },
        error: function (error) {
            alert("Ошибка при уменьшении просмотров");
        },
    });
}

function incrementViews(phraseId) {
    $.ajax({
        url: `/increment_views/${phraseId}`,
        type: "POST",
        success: function (response) {
            const siteId = document.getElementById("siteId").value;
            loadPhrases(siteId); // Перезагрузка списка фраз
        },
        error: function (error) {
            alert("Ошибка при увеличении просмотров");
        },
    });
}

function deletePhrase(phraseId) {
    $.ajax({
        url: `/delete_phrase/${phraseId}`,
        type: "DELETE",
        success: function (response) {
            const siteId = document.getElementById("siteId").value;
            loadPhrases(siteId); // Перезагрузка списка фраз
        },
        error: function (error) {
            alert("Ошибка при удалении фразы");
        },
    });
}
function getPosition(phraseId) {
    // Показываем сообщение "Собираю данные" с использованием SweetAlert
    Swal.fire({
        title: "Собираю данные...",
        text: "Пожалуйста, подождите.",
        didOpen: () => {
            Swal.showLoading();
        },
    });

    $.ajax({
        url: `/phrase_position/${phraseId}`,
        type: "GET",
        success: function (response) {
            // Закрываем предыдущее сообщение
            Swal.close();

            // Обновляем элемент с новой позицией
            const phraseBlock = document.querySelector(`.phrase-block[data-id="${phraseId}"]`);
            if (phraseBlock) {
                const positionElement = phraseBlock.querySelector(".phrase-position");
                if (positionElement) {
                    const newPosition = response.message.replace("Позиция домена в запросе: ", "");
                    const displayPosition =
                        newPosition === "Домен не находится в топ 100" ? ">100" : newPosition;
                    positionElement.innerHTML = displayPosition;
                }
            }

            // Показываем результат
            Swal.fire({
                title: "Результат",
                text: `Позиция фразы: ${response.message}`,
                icon: "info",
            });
        },
        error: function (error) {
            // Закрываем предыдущее сообщение и показываем ошибку
            Swal.close();
            Swal.fire({
                title: "Ошибка",
                text: "Ошибка при получении позиции фразы",
                icon: "error",
            });
        },
    });
}

// Загрузка фраз при загрузке страницы
document.addEventListener("DOMContentLoaded", function () {
    const siteId = document.getElementById("siteId").value;
    console.log("DOM fully loaded and parsed, siteId:", siteId); // Отладочное сообщение
    loadPhrases(siteId);

    // Attach auto-resize to textareas
    const textareas = ["phraseName", "expressPhraseName"];
    textareas.forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener("input", function () {
                autoResizeTextarea(this);
            });
        }
    });
});
