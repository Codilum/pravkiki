function initializeCustomSelect(containerId, selectId) {
    const select = document.getElementById(selectId);
    const container = document.getElementById(containerId);

    const customSelect = document.createElement("div");
    customSelect.classList.add("custom-select");

    const customSelectOptions = document.createElement("div");
    customSelectOptions.classList.add("custom-select-options");

    Array.from(select.options).forEach((option) => {
        const customOption = document.createElement("div");
        customOption.textContent = option.text;
        customOption.dataset.value = option.value;

        customOption.addEventListener("click", () => {
            option.selected = !option.selected;
            updateSelectedOptions(selectId, customSelect);
        });

        customSelectOptions.appendChild(customOption);
    });

    customSelect.addEventListener("click", () => {
        customSelect.classList.toggle("show");
    });

    container.appendChild(customSelect);
    container.appendChild(customSelectOptions);

    // Инициализация выбранных опций
    updateSelectedOptions(selectId, customSelect);
}

// Обновление выбранных опций в кастомном селекте
function updateSelectedOptions(selectId, customSelect) {
    const select = document.getElementById(selectId);
    customSelect.innerHTML = "";

    Array.from(select.options).forEach((option) => {
        if (option.selected) {
            const selectedOption = document.createElement("div");
            selectedOption.textContent = option.text;
            selectedOption.classList.add("selected");
            customSelect.appendChild(selectedOption);
        }
    });
}

// Показ popup для добавления пользователя
function showAddUserPopup() {
    document.getElementById("addUserPopup").style.display = "block";
}

// Скрытие popup для добавления пользователя
function hideAddUserPopup() {
    clearAddUserForm();
    document.getElementById("addUserPopup").style.display = "none";
}

function handleStatusChange(userStatus) {
    const addUsersContainer = document.getElementById("addUsersContainer");
    const addSitesContainer = document.getElementById("addSitesContainer");

    if (userStatus === "manager") {
        const sitesSelect = document.getElementById("sites");
        addUsersContainer.style.display = "block";
        addSitesContainer.style.display = "none";
    } else {
        addUsersContainer.style.display = "none";
        addSitesContainer.style.display = "block";
    }
}

function handleEditStatusChange(userId, username, userStatus, sites, linkedUsers) {
    const editUsersContainer = document.getElementById("editUsersContainer");
    const editSitesContainer = document.getElementById("editSitesContainer");
    const editSitesSelect = document.getElementById("editSites");
    const editUsersSelect = document.getElementById("editUsers");

    if (userStatus === "manager") {
        // Установите выбранных связанных пользователей
        const linkedUsersSet = new Set(
            (Array.isArray(linkedUsers) ? linkedUsers : [])
                .filter((user) => user !== username)
                .map(String)
        );

        Array.from(editUsersSelect.options).forEach((option) => {
            const isSelected = linkedUsersSet.has(option.text);
            option.selected = isSelected;
        });

        updateSelectedOptions(
            "editUsers",
            document.querySelector("#editUsersContainer .custom-select")
        );

        // Скрываем опцию с именем текущего пользователя
        Array.from(
            document.querySelector("#editUsersContainer .custom-select-options").children
        ).forEach((child) => {
            if (child.textContent === username) {
                child.style.display = "none";
            }
        });

        editUsersContainer.style.display = "block";
        editSitesContainer.style.display = "none";
    } else {
        const sitesSet = new Set(sites.map(String));

        Array.from(editSitesSelect.options).forEach((option) => {
            const isSelected = sitesSet.has(option.text);
            option.selected = isSelected;
        });

        updateSelectedOptions(
            "editSites",
            document.querySelector("#editSitesContainer .custom-select")
        );

        // Показываем все опции
        Array.from(
            document.querySelector("#editUsersContainer .custom-select-options").children
        ).forEach((child) => {
            child.style.display = "block";
        });

        editUsersContainer.style.display = "none";
        editSitesContainer.style.display = "block";
    }
}
// Показ popup для редактирования пользователя
function showEditUserPopup(userId, username, userStatus, sites, linkedUsers, balance) {
    const editUserId = document.getElementById("editUserId");
    const editUsername = document.getElementById("editUsername");
    const editUserStatus = document.getElementById("editUserStatus");
    const editUserBalance = document.getElementById("editUserBalance");

    editUserId.value = userId;
    editUsername.value = username;
    editUserStatus.value = userStatus;
    editUserBalance.value = balance || 0;

    handleEditStatusChange(userId, username, userStatus, sites, linkedUsers);

    document.getElementById("editUserPopup").style.display = "block";
}

function hideEditUserPopup() {
    const editUserOptions = document.querySelector("#editUsersContainer .custom-select-options");
    Array.from(editUserOptions.children).forEach((child) => {
        child.style.display = "block";
    });
    document.getElementById("editUserPopup").style.display = "none";
}

// Показ popup для подтверждения удаления пользователя
function showConfirmDeleteUserPopup(userId) {
    const confirmDeletePopup = document.getElementById("confirmDeleteUserPopup");
    confirmDeletePopup.style.display = "block";
    confirmDeletePopup.dataset.userId = userId;
}

// Скрытие popup для подтверждения удаления пользователя
function hideConfirmDeleteUserPopup() {
    document.getElementById("confirmDeleteUserPopup").style.display = "none";
}

// Функция для очистки формы добавления пользователя
function clearAddUserForm() {
    document.getElementById("username").value = "";
    document.getElementById("password").value = "";
    document.getElementById("userStatus").value = "";

    // Очистка выпадающего списка сайтов
    const sitesSelect = document.getElementById("sites");
    Array.from(sitesSelect.options).forEach((option) => {
        option.selected = false;
    });

    // Обновление кастомного селекта для сайтов
    updateSelectedOptions("sites", document.querySelector("#addSitesContainer .custom-select"));

    // Очистка выпадающего списка пользователей
    const usersSelect = document.getElementById("users");
    Array.from(usersSelect.options).forEach((option) => {
        option.selected = false;
    });

    // Обновление кастомного селекта для пользователей
    updateSelectedOptions("users", document.querySelector("#addUsersContainer .custom-select"));
}

function loadUsersOptions(editingUserId = null) {
    $.ajax({
        url: "/get_users",
        type: "GET",
        success: function (response) {
            const usersSelect = document.getElementById("users");
            const editUsersSelect = document.getElementById("editUsers");

            usersSelect.innerHTML = ""; // Очищаем перед загрузкой
            editUsersSelect.innerHTML = ""; // Очищаем перед загрузкой

            response.users.forEach((user) => {
                // Фильтрация пользователей при создании: исключаем пользователей с ролью "admin"
                if (user.userStatus !== "admin") {
                    const option = document.createElement("option");
                    option.value = user.id;
                    option.text = user.username;
                    usersSelect.add(option);
                }

                if (user.userStatus !== "admin" && user.id !== editingUserId) {
                    const editOption = document.createElement("option");
                    editOption.value = user.id;
                    editOption.text = user.username;
                    editUsersSelect.add(editOption);
                }
            });

            // Обновите кастомные селекты после загрузки пользователей
            initializeCustomSelect("addUsersContainer", "users");
            initializeCustomSelect("editUsersContainer", "editUsers");
        },
        error: function (error) {
            alert("Ошибка при загрузке пользователей");
        },
    });
}

// Отправка формы добавления пользователя
document.getElementById("addUserForm").addEventListener("submit", function (e) {
    e.preventDefault();

    const username = document.getElementById("username").value;
    const password = document.getElementById("password").value;
    const userStatus = document.getElementById("userStatus").value;
    const userBalance = parseFloat(document.getElementById("userBalance").value) || 0;

    const sites = Array.from(document.getElementById("sites").selectedOptions).map(
        (option) => option.value
    );

    const linkedUsers = Array.from(document.getElementById("users").selectedOptions).map(
        (option) => option.value
    );

    // Отправка данных на сервер
    $.ajax({
        url: "/add_user",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            username: username,
            password: password,
            userStatus: userStatus,
            balance: userBalance,
            sites: sites,
            linkedUsers: linkedUsers,
        }),
        success: function (response) {
            hideAddUserPopup();
            clearAddUserForm(); // Очистка формы
            loadUsers(); // Перезагрузка списка пользователей
        },
        error: function (error) {
            alert("Ошибка при добавлении пользователя");
        },
    });
});

// Отправка формы редактирования пользователя
document.getElementById("editUserForm").addEventListener("submit", function (e) {
    e.preventDefault();
    const userId = document.getElementById("editUserId").value;
    const username = document.getElementById("editUsername").value;
    const password = document.getElementById("editPassword").value;
    const userStatus = document.getElementById("editUserStatus").value;
    const userBalance = parseFloat(document.getElementById("editUserBalance").value) || 0;

    const sites = Array.from(document.getElementById("editSites").selectedOptions).map(
        (option) => option.value
    );
    const linkedUsers = Array.from(document.getElementById("editUsers").selectedOptions).map(
        (option) => option.value
    );

    // Отправка данных на сервер
    $.ajax({
        url: `/edit_user/${userId}`,
        type: "PUT",
        contentType: "application/json",
        data: JSON.stringify({
            username: username,
            password: password,
            userStatus: userStatus,
            balance: userBalance,
            sites: sites,
            linkedUsers: linkedUsers,
        }),
        success: function (response) {
            hideEditUserPopup();
            loadUsers(); // Перезагрузка списка пользователей
        },
        error: function (error) {
            alert("Ошибка при изменении данных пользователя");
        },
    });
});

function loadUsers() {
    $.ajax({
        url: "/get_users",
        type: "GET",
        success: function (response) {
            const container = document.getElementById("usersBlocksContainer");
            const userCount = document.getElementById("userCount");
            container.innerHTML = "";
            userCount.innerHTML = response.users.length;

            response.users.forEach((user) => {
                const block = document.createElement("div");
                block.className = "user-block";
                block.style.cursor = "pointer";
                block.onclick = function () {
                    window.location.href = `/?user_id=${user.id}`;
                };

                // Apply class for deleted status
                if (user.userStatus === "deleted") {
                    block.classList.add("deleted");
                }

                const name = document.createElement("div");
                name.classList.add("user-column");
                name.innerHTML = `${user.username}`;

                const status = document.createElement("div");
                status.classList.add("user-column");
                status.innerHTML =
                    user.userStatus === "admin"
                        ? "админ"
                        : user.userStatus === "manager"
                            ? "менедж."
                            : "польз.";

                const infoColumn = document.createElement("div");
                infoColumn.classList.add("user-column");
                infoColumn.innerHTML =
                    user.userStatus === "manager" ? user.clients.join(", ") : user.sites.join(", ");
                if (user.userStatus === "deleted") {
                    infoColumn.innerHTML = "удален";
                }
                const balance = document.createElement("div");
                balance.classList.add("user-column");
                balance.innerHTML = user.balance || "0";
                let actions = null;
                if (role === "admin") {
                    actions = document.createElement("div");
                    actions.className = "user-actions";

                    if (user.userStatus === "deleted") {
                        const restoreButton = document.createElement("button");
                        restoreButton.innerHTML = "восст.";
                        restoreButton.onclick = function (event) {
                            event.stopPropagation();
                            restoreUser(user.id);
                        };
                        actions.appendChild(restoreButton);
                    } else {
                        const editButton = document.createElement("button");
                        editButton.innerHTML = "изменить";
                        editButton.onclick = function (event) {
                            event.stopPropagation();
                            showEditUserPopup(
                                user.id,
                                user.username,
                                user.userStatus,
                                user.sites,
                                user.clients,
                                user.balance
                            );
                        };
                        actions.appendChild(editButton);

                        const deleteButton = document.createElement("button");
                        deleteButton.innerHTML = "удалить";
                        deleteButton.onclick = function (event) {
                            event.stopPropagation();
                            showConfirmDeleteUserPopup(user.id);
                        };
                        actions.appendChild(deleteButton);
                    }
                }

                block.appendChild(name);
                block.appendChild(status);
                block.appendChild(infoColumn);
                block.appendChild(balance);
                if (role === "admin") {
                    block.appendChild(actions);
                };
                container.appendChild(block);
            });
        },
        error: function (error) {
            alert("Ошибка при загрузке пользователей");
        },
    });
}

// Функция для восстановления пользователя
function restoreUser(userId) {
    $.ajax({
        url: `/restore_user/${userId}`,
        type: "PUT",
        success: function (response) {
            loadUsers(); // Перезагрузка списка пользователей
        },
        error: function (error) {
            alert("Ошибка при восстановлении пользователя");
        },
    });
}
document.getElementById("confirmDeleteUserButton").addEventListener("click", function () {
    confirmDeleteUser();
});
document.getElementById("cancelDeleteUserButton").addEventListener("click", function () {
    hideConfirmDeleteUserPopup();
});
// Подтверждение удаления пользователя
function confirmDeleteUser() {
    const userId = document.getElementById("confirmDeleteUserPopup").dataset.userId;
    if (!userId) {
        alert("Не удалось получить ID пользователя.");
        return;
    }
    $.ajax({
        url: `/delete_user/${userId}`,
        type: "DELETE",
        success: function (response) {
            hideConfirmDeleteUserPopup();
            loadUsers(); // Перезагрузка списка пользователей
        },
        error: function (error) {
            console.log(error);
            alert(error.responseJSON.message);
        },
    });
}

// Закрытие popup-а при клике вне его
window.onclick = function (event) {
    const addPopup = document.getElementById("addUserPopup");
    const editPopup = document.getElementById("editUserPopup");
    const confirmDeletePopup = document.getElementById("confirmDeleteUserPopup");
    if (event.target === addPopup) {
        hideAddUserPopup();
    } else if (event.target === editPopup) {
        hideEditUserPopup();
    } else if (event.target === confirmDeletePopup) {
        hideConfirmDeleteUserPopup();
    }
};

// Загрузка сайтов в выпадающие списки
function loadSitesOptions() {
    $.ajax({
        url: "/get_sites",
        type: "GET",
        success: function (response) {
            const sitesSelect = document.getElementById("sites");
            const editSitesSelect = document.getElementById("editSites");

            response.sites.forEach((site) => {
                const option = document.createElement("option");
                option.value = site.id;
                option.text = site.siteName;

                const editOption = option.cloneNode(true);

                sitesSelect.add(option);
                editSitesSelect.add(editOption);
            });

            // Обновите кастомные селекты после загрузки сайтов
            initializeCustomSelect("addSitesContainer", "sites");
            initializeCustomSelect("editSitesContainer", "editSites");
        },
        error: function (error) {
            alert("Ошибка при загрузке сайтов");
        },
    });
}

// Обработчик для кнопки добавления пользователя
const addUserBtn = document.getElementById("addUserBtn");
if (addUserBtn) {
    addUserBtn.addEventListener("click", showAddUserPopup);
}
// Добавьте обработчик для изменения статуса в pop-up редактирования
document.getElementById("editUserStatus").addEventListener("change", function () {
    const userId = document.getElementById("editUserId").value;
    const username = document.getElementById("editUsername").value;
    const userStatus = document.getElementById("editUserStatus").value;
    const sites = Array.from(document.getElementById("editSites").selectedOptions).map(
        (option) => option.text
    );
    const linkedUsers = Array.from(document.getElementById("editUsers").selectedOptions).map(
        (option) => option.text
    );
    console.log(userId);
    console.log(username);
    console.log(userStatus);
    console.log(sites);
    console.log(linkedUsers);
    handleEditStatusChange(userId, username, userStatus, sites, linkedUsers);
});
// Загрузка пользователей и сайтов при загрузке страницы
document.addEventListener("DOMContentLoaded", function () {
    const userStatusSelect = document.getElementById("userStatus");
    if (userStatusSelect) {
        handleStatusChange(userStatusSelect.value);
        userStatusSelect.addEventListener("change", function () {
            handleStatusChange(userStatusSelect.value);
        });
    }
    loadUsers();
    if (role === "admin") {
        loadSitesOptions();
        loadUsersOptions();
    }
});
