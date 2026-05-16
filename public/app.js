const state = {
    activePanel: "list",
    aggregationCodeText: "",
    aggregationQueryText: "",
    aggregationResults: [],
    detailCodeText: "Select a document first.",
    detailQueryText: "Select a document first.",
    events: [],
    listCodeText: "",
    listQueryText: "",
    selectedId: undefined
};

const elements = {
    aggregationChart: document.querySelector("#aggregationChart"),
    aggregationKind: document.querySelector("#aggregationKind"),
    aggregationTab: document.querySelector("#aggregationTab"),
    codeText: document.querySelector("#codeText"),
    detailSummary: document.querySelector("#detailSummary"),
    documentJson: document.querySelector("#documentJson"),
    documentTab: document.querySelector("#documentTab"),
    eventRows: document.querySelector("#eventRows"),
    fromFilter: document.querySelector("#fromFilter"),
    insertSampleButton: document.querySelector("#insertSampleButton"),
    limitFilter: document.querySelector("#limitFilter"),
    listTab: document.querySelector("#listTab"),
    maxValueFilter: document.querySelector("#maxValueFilter"),
    minValueFilter: document.querySelector("#minValueFilter"),
    querySummary: document.querySelector("#querySummary"),
    queryText: document.querySelector("#queryText"),
    resetButton: document.querySelector("#resetButton"),
    resultSummary: document.querySelector("#resultSummary"),
    searchFilter: document.querySelector("#searchFilter"),
    sensorIdFilter: document.querySelector("#sensorIdFilter"),
    siteFilter: document.querySelector("#siteFilter"),
    statusLine: document.querySelector("#statusLine"),
    tagFilter: document.querySelector("#tagFilter"),
    toFilter: document.querySelector("#toFilter"),
    typeFilter: document.querySelector("#typeFilter")
};

const filterElements = [
    elements.sensorIdFilter,
    elements.typeFilter,
    elements.siteFilter,
    elements.tagFilter,
    elements.fromFilter,
    elements.toFilter,
    elements.minValueFilter,
    elements.maxValueFilter,
    elements.searchFilter,
    elements.limitFilter
];

let filterTimer;

function option(label, value = label) {
    const optionElement = document.createElement("option");
    optionElement.value = value;
    optionElement.textContent = label;
    return optionElement;
}

function fillSelect(selectElement, values, emptyLabel) {
    const currentValue = selectElement.value;
    selectElement.replaceChildren(option(emptyLabel, ""));

    values.forEach((value) => selectElement.append(option(value)));

    if (values.includes(currentValue)) {
        selectElement.value = currentValue;
    }
}

function formatLocalDateTime(isoValue) {
    if (!isoValue) {
        return "";
    }

    const date = new Date(isoValue);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");

    return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function formatDisplayTime(isoValue) {
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "short",
        timeStyle: "short"
    }).format(new Date(isoValue));
}

function formatValue(event) {
    return `${Number(event.value).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${event.unit}`;
}

function filtersToParams(includeLimit = true) {
    const params = new URLSearchParams();

    const mappings = [
        ["sensorId", elements.sensorIdFilter.value],
        ["type", elements.typeFilter.value],
        ["site", elements.siteFilter.value],
        ["tag", elements.tagFilter.value],
        ["from", elements.fromFilter.value ? new Date(elements.fromFilter.value).toISOString() : ""],
        ["to", elements.toFilter.value ? new Date(elements.toFilter.value).toISOString() : ""],
        ["minValue", elements.minValueFilter.value],
        ["maxValue", elements.maxValueFilter.value],
        ["search", elements.searchFilter.value.trim()]
    ];

    mappings.forEach(([key, value]) => {
        if (value) {
            params.set(key, value);
        }
    });

    if (includeLimit) {
        params.set("limit", elements.limitFilter.value || "25");
    }

    return params;
}

async function requestJson(url, options) {
    const response = await fetch(url, options);

    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || body.message || `Request failed: ${response.status}`);
    }

    return response.json();
}

async function loadFacets() {
    const facets = await requestJson("/api/facets");

    fillSelect(elements.sensorIdFilter, facets.sensorIds, "All sensors");
    fillSelect(elements.typeFilter, facets.types, "All types");
    fillSelect(elements.siteFilter, facets.sites, "All sites");
    fillSelect(elements.tagFilter, facets.tags, "All tags");

    elements.aggregationKind.replaceChildren();
    Object.entries(facets.aggregations).forEach(([value, label]) => {
        elements.aggregationKind.append(option(label, value));
    });

    if (facets.timeRange) {
        elements.fromFilter.placeholder = formatLocalDateTime(facets.timeRange.from);
        elements.toFilter.placeholder = formatLocalDateTime(facets.timeRange.to);
    }
}

function renderEvents(total, limit) {
    elements.eventRows.replaceChildren();

    if (state.events.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 6;
        cell.className = "emptyState";
        cell.textContent = "No documents match the current filters.";
        row.append(cell);
        elements.eventRows.append(row);
        elements.resultSummary.textContent = "0 matching documents";
        return;
    }

    state.events.forEach((event) => {
        const row = document.createElement("tr");
        row.dataset.id = event._id;
        row.className = event._id === state.selectedId ? "selected" : "";

        const type = document.createElement("span");
        type.className = "typePill";
        type.textContent = event.type;

        const cells = [
            event._id,
            event.sensorId,
            type,
            formatValue(event),
            formatDisplayTime(event.timestamp),
            event.location.site
        ];

        cells.forEach((value) => {
            const cell = document.createElement("td");

            if (value instanceof HTMLElement) {
                cell.append(value);
            } else {
                cell.textContent = value;
            }

            row.append(cell);
        });

        row.addEventListener("click", () => selectEvent(event._id));
        elements.eventRows.append(row);
    });

    elements.resultSummary.textContent = `Showing ${state.events.length} of ${total} matching documents, limited to ${limit}.`;
}

function renderDocument(event) {
    if (!event) {
        elements.documentJson.textContent = "{}";
        elements.detailSummary.textContent = "Select an event to inspect its full document.";
        return;
    }

    elements.documentJson.textContent = JSON.stringify(event, null, 2);
    elements.detailSummary.textContent = `${event._id} from ${event.sensorId}, stored with nested location, device, tags, and optional alert data.`;
}

function activatePanel(panelName) {
    state.activePanel = panelName;

    elements.listTab.classList.toggle("active", panelName === "list");
    elements.documentTab.classList.toggle("active", panelName === "document");
    elements.aggregationTab.classList.toggle("active", panelName === "aggregation");

    if (panelName === "document") {
        elements.queryText.textContent = state.detailQueryText;
        elements.codeText.textContent = state.detailCodeText;
        elements.querySummary.textContent = "A selected row becomes a direct findOne lookup by _id.";
        return;
    }

    if (panelName === "aggregation") {
        elements.queryText.textContent = state.aggregationQueryText;
        elements.codeText.textContent = state.aggregationCodeText;
        elements.querySummary.textContent = "The aggregation uses the same active filters as the event list.";
        return;
    }

    elements.queryText.textContent = state.listQueryText;
    elements.codeText.textContent = state.listCodeText;
    elements.querySummary.textContent = "The find query reflects the active filters, sort order, and limit.";
}

function renderAggregation() {
    elements.aggregationChart.replaceChildren();

    if (state.aggregationResults.length === 0) {
        const empty = document.createElement("li");
        empty.className = "emptyState";
        empty.textContent = "No aggregation rows for the current filters.";
        elements.aggregationChart.append(empty);
        return;
    }

    const metricValues = state.aggregationResults.map(metricForRow);
    const maxMetric = Math.max(...metricValues, 1);

    state.aggregationResults.forEach((row, index) => {
        const metric = metricValues[index];
        const chartRow = document.createElement("li");
        chartRow.className = "chartRow";

        const label = document.createElement("div");
        label.className = "chartLabel";
        label.title = String(row._id);
        label.textContent = row._id;

        const track = document.createElement("div");
        track.className = "barTrack";
        const fill = document.createElement("div");
        fill.className = "barFill";
        fill.style.width = `${Math.max((metric / maxMetric) * 100, 2)}%`;
        track.append(fill);

        const value = document.createElement("div");
        value.className = "chartValue";
        value.textContent = formatMetric(row);

        chartRow.append(label, track, value);
        elements.aggregationChart.append(chartRow);
    });
}

function metricForRow(row) {
    return Number(row.averageValue ?? row.events ?? 0);
}

function formatMetric(row) {
    if (row.averageValue !== undefined) {
        return Number(row.averageValue).toLocaleString(undefined, { maximumFractionDigits: 2 });
    }

    return Number(row.events).toLocaleString();
}

async function loadEvents() {
    const panelAfterLoad = state.activePanel === "aggregation" ? "aggregation" : "list";
    const params = filtersToParams(true);
    const data = await requestJson(`/api/events?${params.toString()}`);

    state.events = data.events;
    state.listQueryText = data.queryText;
    state.listCodeText = data.codeText;

    if (!state.events.some((event) => event._id === state.selectedId)) {
        state.selectedId = state.events[0]?._id;
    }

    renderEvents(data.total, data.limit);
    activatePanel(panelAfterLoad);

    if (state.selectedId) {
        await selectEvent(state.selectedId, false);
    } else {
        renderDocument(undefined);
    }
}

async function selectEvent(id, switchPanel = true) {
    state.selectedId = id;
    Array.from(elements.eventRows.querySelectorAll("tr")).forEach((row) => {
        row.classList.toggle("selected", row.dataset.id === id);
    });

    const data = await requestJson(`/api/events/${encodeURIComponent(id)}`);
    state.detailQueryText = data.queryText;
    state.detailCodeText = data.codeText;
    renderDocument(data.event);

    if (switchPanel) {
        activatePanel("document");
    }
}

async function loadAggregation() {
    const params = filtersToParams(false);
    params.set("kind", elements.aggregationKind.value || "avgByType");
    const data = await requestJson(`/api/aggregation?${params.toString()}`);

    state.aggregationResults = data.results;
    state.aggregationQueryText = data.queryText;
    state.aggregationCodeText = data.codeText;
    renderAggregation();

    if (state.activePanel === "aggregation") {
        activatePanel("aggregation");
    }
}

async function refreshData() {
    try {
        elements.statusLine.textContent = "Loading MongoDB documents...";
        await loadEvents();
        await loadAggregation();
        elements.statusLine.textContent = "Connected to MongoDB demo data.";
    } catch (error) {
        showError(error);
    }
}

function scheduleRefresh() {
    window.clearTimeout(filterTimer);
    filterTimer = window.setTimeout(refreshData, 220);
}

function resetFilters() {
    filterElements.forEach((element) => {
        if (element === elements.limitFilter) {
            element.value = "25";
        } else {
            element.value = "";
        }
    });

    refreshData();
}

function clearFiltersWithoutRefresh() {
    filterElements.forEach((element) => {
        if (element === elements.limitFilter) {
            element.value = "25";
        } else {
            element.value = "";
        }
    });
}

async function insertSample() {
    try {
        elements.insertSampleButton.disabled = true;
        elements.statusLine.textContent = "Inserting a sample MongoDB document...";
        const data = await requestJson("/api/events/sample", { method: "POST" });

        await loadFacets();
        clearFiltersWithoutRefresh();
        elements.sensorIdFilter.value = data.event.sensorId;
        await refreshData();
        await selectEvent(data.event._id, true);
        elements.statusLine.textContent = `Inserted ${data.event._id} and refreshed the live query.`;
    } catch (error) {
        showError(error);
    } finally {
        elements.insertSampleButton.disabled = false;
    }
}

function showError(error) {
    elements.statusLine.textContent = error.message;
    elements.queryText.textContent = "";
    elements.codeText.textContent = "";
    elements.eventRows.replaceChildren();
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.className = "errorState";
    cell.textContent = error.message;
    row.append(cell);
    elements.eventRows.append(row);
}

function wireEvents() {
    filterElements.forEach((element) => {
        element.addEventListener("input", scheduleRefresh);
        element.addEventListener("change", scheduleRefresh);
    });
    elements.aggregationKind.addEventListener("input", loadAggregation);
    elements.aggregationKind.addEventListener("change", loadAggregation);
    elements.listTab.addEventListener("click", () => activatePanel("list"));
    elements.documentTab.addEventListener("click", () => activatePanel("document"));
    elements.aggregationTab.addEventListener("click", () => activatePanel("aggregation"));
    elements.resetButton.addEventListener("click", resetFilters);
    elements.insertSampleButton.addEventListener("click", insertSample);
}

async function init() {
    try {
        wireEvents();
        await loadFacets();
        await refreshData();
    } catch (error) {
        showError(error);
    }
}

init();
