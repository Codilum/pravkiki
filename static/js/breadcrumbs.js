let breadcrumbTimer;
let closeTimer;
let submenuTimer;

document.addEventListener("DOMContentLoaded", function () {
    initBreadcrumbs();
});

function initBreadcrumbs() {
    const breadcrumbItems = document.querySelectorAll(".breadcrumb-item");

    breadcrumbItems.forEach((item) => {
        item.addEventListener("mouseenter", function () {
            clearTimeout(closeTimer);
            const level = this.getAttribute("data-level");
            if (!level) return;

            breadcrumbTimer = setTimeout(() => {
                showBreadcrumbMenu(this, level);
            }, 300);
        });

        item.addEventListener("mouseleave", function () {
            clearTimeout(breadcrumbTimer);
            const dropdown = this.querySelector(".breadcrumb-dropdown");
            if (dropdown && dropdown.classList.contains("visible")) {
                closeTimer = setTimeout(() => {
                    dropdown.classList.remove("visible");
                }, 400);
            }
        });

        const dropdown = item.querySelector(".breadcrumb-dropdown");
        if (dropdown) {
            dropdown.addEventListener("mouseenter", function () {
                clearTimeout(closeTimer);
            });
            dropdown.addEventListener("mouseleave", function () {
                closeTimer = setTimeout(() => {
                    this.classList.remove("visible");
                }, 400);
            });
        }
    });
}

function showBreadcrumbMenu(container, level) {
    const dropdown = container.querySelector(".breadcrumb-dropdown");
    if (!dropdown) return;

    if (dropdown.classList.contains("visible") && dropdown.innerHTML !== "" && !dropdown.querySelector(".loading-spinner")) return;

    dropdown.innerHTML = '<div class="loading-spinner">Загрузка...</div>';
    dropdown.classList.add("visible");

    if (level === "sites") {
        fetchSites(dropdown);
    } else if (level === "phrases") {
        const siteId = container.getAttribute("data-site-id");
        fetchPhrases(dropdown, siteId);
    }
}

function fetchSites(dropdown) {
    const role = window.role || 'user';
    const username = window.username || '';

    $.ajax({
        url: `/get_sites/${role}/${username}`,
        type: "GET",
        success: function (resp) {
            dropdown.innerHTML = "";
            if (resp.sites && resp.sites.length > 0) {
                resp.sites.forEach(site => {
                    const itemWrapper = document.createElement("div");
                    itemWrapper.className = "breadcrumb-item-with-submenu";

                    const a = document.createElement("a");
                    a.href = `/phrases/${site.id}`;
                    a.innerHTML = `${site.siteName} <i class="fas fa-chevron-right"></i>`;

                    const submenu = document.createElement("div");
                    submenu.className = "breadcrumb-submenu";

                    itemWrapper.appendChild(a);
                    itemWrapper.appendChild(submenu);
                    dropdown.appendChild(itemWrapper);

                    itemWrapper.addEventListener("mouseenter", function () {
                        clearTimeout(submenuTimer);
                        submenuTimer = setTimeout(() => {
                            showSubmenu(submenu, site.id);
                        }, 200);
                    });

                    itemWrapper.addEventListener("mouseleave", function () {
                        clearTimeout(submenuTimer);
                    });
                });
            } else {
                dropdown.innerHTML = '<div class="no-data">Нет доступных сайтов</div>';
            }
        },
        error: function () { dropdown.innerHTML = '<div class="no-data">Ошибка загрузки</div>'; }
    });
}

function showSubmenu(submenu, siteId) {
    // Only fetch if empty or showing loading
    if (submenu.innerHTML !== "" && !submenu.querySelector(".loading-spinner")) return;

    submenu.innerHTML = '<div class="loading-spinner">Загрузка...</div>';
    fetchPhrases(submenu, siteId);
}

function fetchPhrases(container, siteId) {
    if (!siteId) {
        container.innerHTML = '<div class="no-data">Ошибка: ID сайта не найден</div>';
        return;
    }
    $.ajax({
        url: `/get_phrases/${siteId}`,
        type: "GET",
        success: function (response) {
            container.innerHTML = "";
            if (response.phrases && response.phrases.length > 0) {
                response.phrases.forEach(phrase => {
                    const a = document.createElement("a");
                    a.href = `/phraseDetails/${phrase.id}`;
                    a.innerText = phrase.phraseText;
                    container.appendChild(a);
                });
            } else {
                container.innerHTML = '<div class="no-data">Нет доступных фраз</div>';
            }
        },
        error: function () {
            container.innerHTML = '<div class="no-data">Ошибка загрузки</div>';
        }
    });
}
