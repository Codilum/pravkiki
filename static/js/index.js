function showAddSitePopup() {
    document.getElementById("addSitePopup").style.display = "block";
}

function hideAddSitePopup() {
    document.getElementById("addSitePopup").style.display = "none";
}

function showEditSitePopup(siteId, siteName, service, region) {
    document.getElementById("editSiteId").value = siteId;
    document.getElementById("editSiteName").value = siteName;
    document.getElementById("editService").value = service;
    document.getElementById("editRegion").value = region;
    document.getElementById("editSitePopup").style.display = "block";
}

function hideEditSitePopup() {
    document.getElementById("editSitePopup").style.display = "none";
}

function showConfirmDeletePopup(siteId) {
    document.getElementById("confirmDeletePopup").style.display = "block";
    document.getElementById("confirmDeleteBtn").onclick = function () {
        deleteSite(siteId);
        hideConfirmDeletePopup();
    };
}

function hideConfirmDeletePopup() {
    document.getElementById("confirmDeletePopup").style.display = "none";
}

document.getElementById("addSiteForm").addEventListener("submit", function (e) {
    e.preventDefault();
    const siteName = document.getElementById("siteName").value;
    const service = document.getElementById("service").value;
    const region = document.getElementById("region").value;
    $.ajax({
        url: "/add_site",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            siteName: siteName,
            service: service,
            region: region,
        }),
        success: function (response) {
            hideAddSitePopup();
            location.reload(); // Перезагрузка страницы для обновления списка сайтов
        },
        error: function (error) {
            alert("Ошибка при добавлении сайта");
        },
    });
});

// Функция для показа popup ввода бюджета
function showBudgetPopup(siteId, phrasesCount, siteBudget) {
    const totalBudgetInput = document.getElementById("totalBudget");
    const phraseBudgetInput = document.getElementById("phraseBudget");
    const siteIdInput = document.getElementById("siteIdForBudget");

    const budgetText = siteBudget ? siteBudget.toString() : "";
    let budgetValue = parseInt(budgetText, 10); // Парсим число из строки
    if (Number.isNaN(budgetValue)) {
        budgetValue = 0;
    }

    if (budgetText.includes("/день")) {
        totalBudgetInput.value = budgetValue;
        phraseBudgetInput.value = 0;
    } else if (budgetText.includes("/клик")) {
        totalBudgetInput.value = 0;
        phraseBudgetInput.value = budgetValue;
    } else {
        totalBudgetInput.value = 0;
        phraseBudgetInput.value = 0;
    }

    siteIdInput.value = siteId;
    document.getElementById("budgetPopup").style.display = "block";

    totalBudgetInput.oninput = function () {
        if (totalBudgetInput.value !== "") {
            phraseBudgetInput.value = 0;
        }
    };

    phraseBudgetInput.oninput = function () {
        if (phraseBudgetInput.value !== "") {
            totalBudgetInput.value = 0;
        }
    };
}

// Функция для показа popup ввода токена
function showTokenPopup() {
    const tokenPopup = document.getElementById("tokenPopup");
    $.ajax({
        url: "/api/get-token",
        type: "GET",
        contentType: "application/json",
        success: function (response) {
            const input = document.getElementById("tokenValue");
            input.value = response.token || ""; // Устанавливаем токен в input
        },
        error: function (error) {
            alert("Ошибка при получении токена");
        },
    });
    tokenPopup.style.display = "block";
}
// Обработчик формы ввода токена
document.getElementById("tokenForm").addEventListener("submit", function (e) {
    e.preventDefault();
    const token = document.getElementById("tokenValue").value;

    $.ajax({
        url: "/api/set-token",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            token: token,
        }),
        success: function (response) {
            hideTokenPopup();
        },
        error: function (error) {
            alert("Ошибка при обновлении токена");
        },
    });
});
// Обработчик формы ввода бюджета
document.getElementById("budgetForm").addEventListener("submit", function (e) {
    e.preventDefault();
    const siteId = document.getElementById("siteIdForBudget").value;
    const totalBudget = document.getElementById("totalBudget").value;
    const phraseBudget = document.getElementById("phraseBudget").value;

    const data = {};

    data.totalBudgetPerDay = totalBudget;
    data.totalBudgetPerClick = phraseBudget;
    $.ajax({
        url: `/update_budget/${siteId}`,
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify(data),
        success: function (response) {
            hideBudgetPopup();
            loadSites();
        },
        error: function (error) {
            alert(error.responseJSON.error);
        },
    });
});

function hideBudgetPopup() {
    document.getElementById("budgetPopup").style.display = "none";
}

function hideTokenPopup() {
    document.getElementById("tokenPopup").style.display = "none";
}

document.getElementById("editSiteForm").addEventListener("submit", function (e) {
    e.preventDefault();
    const siteId = document.getElementById("editSiteId").value;
    const siteName = document.getElementById("editSiteName").value;
    const service = document.getElementById("editService").value;
    const region = document.getElementById("editRegion").value;
    $.ajax({
        url: `/edit_site/${siteId}`,
        type: "PUT",
        contentType: "application/json",
        data: JSON.stringify({
            siteName: siteName,
            service: service,
            region: region,
        }),
        success: function (response) {
            hideEditSitePopup();
            loadSites(); // Перезагрузка списка сайтов
        },
        error: function (error) {
            alert("Ошибка при изменении данных сайта");
        },
    });
});

// Закрытие popup-а при клике вне его
window.onclick = function (event) {
    const addPopup = document.getElementById("addSitePopup");
    const editPopup = document.getElementById("editSitePopup");
    const budgetPopup = document.getElementById("budgetPopup");
    const confirmDeletePopup = document.getElementById("confirmDeletePopup");
    const tokenPopup = document.getElementById("tokenPopup");
    if (event.target === addPopup) {
        hideAddSitePopup();
    } else if (event.target === editPopup) {
        hideEditSitePopup();
    } else if (event.target === budgetPopup) {
        hideBudgetPopup();
    } else if (event.target === confirmDeletePopup) {
        hideConfirmDeletePopup();
    } else if (event.target === tokenPopup) {
        hideTokenPopup();
    }
};
function loadSites() {
    const urlParams = new URLSearchParams(window.location.search);
    const userId = urlParams.get('user_id');
    const queryData = {};
    if (userId) {
        queryData.user_id = userId;
    }

    $.ajax({
        url: `/get_sites/${role}/${username}`,
        type: "GET",
        data: queryData,
        success: function (response) {
            const container = document.getElementById("siteBlocksContainer");
            const siteCount = document.getElementById("siteCount");
            container.innerHTML = "";
            siteCount.innerHTML = response.sites.length;
            response.sites.forEach((site) => {
                const block = document.createElement("tr");
                block.className = "site-block";
                block.onclick = function () {
                    window.location.href = `/phrases/${site.id}`;
                };

                if (role === "user") {
                    document.querySelector(".site-column-budget").style.display = "none";
                }
                const name = document.createElement("td");
                name.classList.add("site-column");
                name.innerHTML = `${site.siteName}`;

                const service = document.createElement("td");
                service.classList.add("site-column");
                service.innerHTML = `${site.service}`;

                const region = document.createElement("td");
                region.classList.add("site-column");
                region.innerHTML = `${site.region}`;

                const phraseBudget = document.createElement("td");
                phraseBudget.classList.add("site-column");
                phraseBudget.innerHTML = site.budget || "Не указан";

                const actions = document.createElement("td");
                actions.className = "site-actions";

                if (role === "user") {
                    // Если роль user, добавляем кнопки открытия сайта
                    const openButton = document.createElement("button");
                    openButton.innerHTML = "открыть";
                    openButton.onclick = function (event) {
                        event.stopPropagation();
                        window.location.href = `/phrases/${site.id}`;
                    };

                    actions.appendChild(openButton);
                } else {
                    // Если роль admin или manager, добавляем кнопки редактирования, удаления и бюджета
                    const editButton = document.createElement("button");
                    editButton.innerHTML = "изменить";
                    editButton.onclick = function (event) {
                        event.stopPropagation();
                        showEditSitePopup(site.id, site.siteName, site.service, site.region);
                    };

                    const deleteButton = document.createElement("button");
                    deleteButton.innerHTML = "удалить";
                    deleteButton.onclick = function (event) {
                        event.stopPropagation();
                        showConfirmDeletePopup(site.id);
                    };

                    const budgetButton = document.createElement("button");
                    budgetButton.innerHTML = "бюджет";
                    budgetButton.onclick = function (event) {
                        event.stopPropagation();
                        showBudgetPopup(site.id, site.phrasesCount, site.budget);
                    };

                    actions.appendChild(editButton);
                    actions.appendChild(deleteButton);
                    actions.appendChild(budgetButton);
                }

                block.appendChild(name);
                block.appendChild(service);
                block.appendChild(region);
                if (role !== "user") {
                    block.appendChild(phraseBudget);
                }

                block.appendChild(actions);
                container.appendChild(block);
            });
        },
        error: function (error) {
            alert("Ошибка при загрузке сайтов");
        },
    });
}

function deleteSite(siteId) {
    $.ajax({
        url: `/delete_site/${siteId}`,
        type: "DELETE",
        success: function (response) {
            loadSites(); // Перезагрузка списка сайтов
        },
        error: function (error) {
            alert("Ошибка при удалении сайта");
        },
    });
}
function updateUserBalance() {
    $.ajax({
        url: "/get_user_balance", // URL для получения баланса пользователя
        type: "GET",
        success: function (response) {
            $("#userBalance").text(" " + response.balance + " руб.");
        },
        error: function () {
            $("#userBalance").text("Ошибка");
        },
    });
}
// Обработчик для кнопки добавления сайта
document.addEventListener("DOMContentLoaded", function () {
    console.log("DOM fully loaded and parsed");

    const addSiteBtn = document.getElementById("addSiteBtn");
    if (addSiteBtn) {
        addSiteBtn.addEventListener("click", showAddSitePopup);
    }
    // Загрузка сайтов при загрузке страницы
    loadSites();
    updateUserBalance();
});
