document.addEventListener("DOMContentLoaded", function () {
  console.log("DOM fully loaded and parsed");
  loadSites();

  // Функция для загрузки сайтов
  function loadSites() {
    $.ajax({
      url: `/get_sites`,
      type: "GET",
      success: function (response) {
        const siteButtonsContainer = document.getElementById(
          "siteButtonsContainer"
        );
        siteButtonsContainer.innerHTML = "";

        response.sites.forEach((site) => {
          const siteButton = document.createElement("button");
          siteButton.className = "site-btn";
          siteButton.textContent = site.siteName;
          siteButton.onclick = function () {
            loadPhrases(site.id);
          };

          siteButtonsContainer.appendChild(siteButton);
        });

        // Добавляем кнопку "по всем сайтам" после загрузки сайтов
        const allSitesButton = document.createElement("button");
        allSitesButton.className = "site-btn all-sites";
        allSitesButton.textContent = "по всем сайтам";
        allSitesButton.onclick = function () {
          loadPhrases("all");
        };
        siteButtonsContainer.appendChild(allSitesButton);
      },
      error: function (error) {
        alert("Ошибка при загрузке сайтов");
      },
    });
  }

  // Функция для загрузки фраз
  function loadPhrases(siteId) {
    $.ajax({
      url: siteId === "all" ? `/get_all_phrases` : `/get_phrases/${siteId}`,
      type: "GET",
      success: function (response) {
        const tableContainer = document.getElementById("tableContainer");
        const phrasesTableBody = document
          .getElementById("phrasesTable")
          .querySelector("tbody");

        tableContainer.style.display = "block";
        phrasesTableBody.innerHTML = "";

        response.phrases.forEach((phrase) => {
          const row = document.createElement("tr");

          const siteCell = document.createElement("td");
          siteCell.textContent = phrase.siteName;

          const phraseCell = document.createElement("td");
          phraseCell.textContent = phrase.phraseText;

          const viewsCell = document.createElement("td");
          viewsCell.textContent = phrase.views;

          row.appendChild(siteCell);
          row.appendChild(phraseCell);
          row.appendChild(viewsCell);
          phrasesTableBody.appendChild(row);
        });
      },
      error: function (error) {
        alert("Ошибка при загрузке фраз");
      },
    });
  }
});
