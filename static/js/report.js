document.addEventListener("DOMContentLoaded", function () {
  console.log("DOM fully loaded and parsed");
  loadReports();

  document
    .getElementById("addReportForm")
    .addEventListener("submit", function (e) {
      e.preventDefault();
      const reportName = document.getElementById("reportName").value;
      const selectedSites = Array.from(
        document.querySelectorAll(
          '#siteSelection input[type="checkbox"]:checked'
        )
      ).map((checkbox) => checkbox.value);

      $.ajax({
        url: "/add_report",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({
          reportName: reportName,
          siteIds: selectedSites,
        }),
        success: function (response) {
          hideAddReportPopup();
          loadReports(); // Перезагрузка списка отчетов
        },
        error: function (error) {
          alert("Ошибка при добавлении отчета");
        },
      });
    });

  document
    .getElementById("editReportForm")
    .addEventListener("submit", function (e) {
      e.preventDefault();
      const reportId = document.getElementById("editReportId").value;
      const reportName = document.getElementById("editReportName").value;
      const selectedSites = Array.from(
        document.querySelectorAll(
          '#editSiteSelection input[type="checkbox"]:checked'
        )
      ).map((checkbox) => checkbox.value);

      $.ajax({
        url: `/edit_report/${reportId}`,
        type: "PUT",
        contentType: "application/json",
        data: JSON.stringify({
          reportName: reportName,
          siteIds: selectedSites,
        }),
        success: function (response) {
          hideEditReportPopup();
          loadReports(); // Перезагрузка списка отчетов
        },
        error: function (error) {
          alert("Ошибка при изменении отчета");
        },
      });
    });
});

function showAddReportPopup() {
  loadSitesForSelection("siteSelection"); // Загружаем сайты перед отображением popup
  document.getElementById("addReportPopup").style.display = "block";
}

function hideAddReportPopup() {
  document.getElementById("addReportPopup").style.display = "none";
}

function showEditReportPopup(reportId, reportName, selectedSiteIds) {
  document.getElementById("editReportId").value = reportId;
  document.getElementById("editReportName").value = reportName;
  loadSitesForSelection("editSiteSelection", selectedSiteIds);
  document.getElementById("editReportPopup").style.display = "block";
}

function hideEditReportPopup() {
  document.getElementById("editReportPopup").style.display = "none";
}

function loadSitesForSelection(containerId, selectedSiteIds = []) {
  $.ajax({
    url: "/get_sites",
    type: "GET",
    success: function (response) {
      const siteSelection = document.getElementById(containerId);
      siteSelection.innerHTML = ""; // Очищаем предыдущие данные
      response.sites.forEach((site) => {
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.id = `site-${containerId}-${site.id}`;
        checkbox.value = site.id;
        if (selectedSiteIds.includes(site.id.toString())) {
          checkbox.checked = true;
        }

        const label = document.createElement("label");
        label.htmlFor = `site-${containerId}-${site.id}`;
        label.textContent = site.siteName;

        siteSelection.appendChild(checkbox);
        siteSelection.appendChild(label);
        siteSelection.appendChild(document.createElement("br"));
      });
    },
    error: function (error) {
      alert("Ошибка при загрузке сайтов");
    },
  });
}

function loadReports() {
  $.ajax({
    url: "/get_reports",
    type: "GET",
    success: function (response) {
      const container = document.getElementById("reportBlocksContainer");
      const reportCount = document.getElementById("reportCount");
      container.innerHTML = "";
      reportCount.innerHTML = response.reports.length;

      response.reports.forEach((report) => {
        const block = document.createElement("div");
        block.className = "report-block";
        block.onclick = function () {
          window.location.href = `/report/${report.id}`;
        };

        const date = document.createElement("div");
        date.innerHTML = `Дата: ${report.dateOfCreation}`;

        const name = document.createElement("div");
        name.innerHTML = `Название отчета: ${report.reportName}`;

        const sites = document.createElement("div");
        sites.innerHTML = `Сайты: ${report.sites
          .map((site) => site.siteName)
          .join(", ")}`;

        const actions = document.createElement("div");
        actions.className = "report-actions";

        const editButton = document.createElement("button");
        editButton.innerHTML = "Изменить";
        editButton.onclick = function (event) {
          event.stopPropagation();
          showEditReportPopup(
            report.id,
            report.reportName,
            report.sites.map((site) => site.id.toString())
          );
        };

        const deleteButton = document.createElement("button");
        deleteButton.innerHTML = "Удалить";
        deleteButton.onclick = function (event) {
          event.stopPropagation();
          deleteReport(report.id);
        };

        actions.appendChild(editButton);
        actions.appendChild(deleteButton);
        block.appendChild(date);
        block.appendChild(name);
        block.appendChild(sites);
        block.appendChild(actions);
        container.appendChild(block);
      });
    },
    error: function (error) {
      alert("Ошибка при загрузке отчетов");
    },
  });
}

function deleteReport(reportId) {
  $.ajax({
    url: `/delete_report/${reportId}`,
    type: "DELETE",
    success: function (response) {
      loadReports(); // Перезагрузка списка отчетов
    },
    error: function (error) {
      alert("Ошибка при удалении отчета");
    },
  });
}

// Закрытие popup-а при клике вне его
window.onclick = function (event) {
  const addPopup = document.getElementById("addReportPopup");
  const editPopup = document.getElementById("editReportPopup");
  if (event.target === addPopup) {
    hideAddReportPopup();
  } else if (event.target === editPopup) {
    hideEditReportPopup();
  }
};
